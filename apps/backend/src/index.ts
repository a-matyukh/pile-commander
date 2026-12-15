import { load_env } from "./env";
import { create_s3 } from "./s3";
import { ApiError, bearer_token, require_user, service_client, user_client } from "./auth";
import { handle_ai_chat, handle_ai_models, measure_ai_store, supabase_ai_store, type AiDeps } from "./ai/proxy";
import {
	handle_download_presign,
	handle_finalize,
	handle_hub_preview_download,
	handle_hub_preview_finalize,
	handle_hub_preview_upload,
	handle_upload_presign,
} from "./blobs";
import { handle_copy_clones } from "./copy";
import { handle_delete_account } from "./account";
import { handle_checkout, handle_plans, handle_portal } from "./billing/routes";
import { handle_polar_webhook } from "./billing/webhook";
import { handle_send_email } from "./mail";
import { handle_workspace_invite } from "./invites";
import { handle_before_user_created } from "./signup";
import { handle_plunk_events } from "./mail_events";
import { handle_feedback, start_feedback_worker } from "./feedback";
import { OpsErrorLog, create_health, database_probe, start_ops_worker } from "./ops";
import { feedback_cors_headers, feedback_origin_allowed } from "./feedback_origins";
import { start_gc_worker } from "./gc";
import { start_derivative_worker } from "./derivatives";
import { create_download_meter, create_egress_meter, start_egress_worker } from "./egress";
import { start_moderation_worker } from "./moderation";
import { RateLimiter, client_ip, enforce_rate_limits } from "./ratelimit";

const env = load_env();
const s3 = create_s3(env);
const service = env.supabase_service_role_key ? service_client(env) : null;
const limiter = new RateLimiter();
// "Pile Commander AI": the provider's key stays here; the wallet is the
// database's (ai/proxy.ts)
const ai_deps: AiDeps = {
	ai: env.ai,
	store: env.ai.measure ? measure_ai_store() : service ? supabase_ai_store(service) : null,
	user_of: async (req) => {
		// measuring on a local backend: no account, no wallet (never set AI_MEASURE on a server)
		if (env.ai.measure) return "measure";
		const token = bearer_token(req);
		return (await require_user(user_client(env, token), token)).id;
	},
	fetch,
	new_id: () => crypto.randomUUID(),
};
// public-link egress meter; without the service role nothing is counted
const meter = service ? create_egress_meter(env, service) : null;
// Download as .pile ledger: originals charged to the account that downloads
const downloads = service ? create_download_meter(env, service) : null;

// A rejected cron handler promise exits the process without a listener
// (setTimeout semantics) — log and keep the server alive instead
const ops_errors = new OpsErrorLog();
const health = create_health(database_probe(service));
process.on("unhandledRejection", (err) => {
	console.error("unhandled rejection:", err);
	ops_errors.note("unhandled rejection", err);
});

// Permissive CORS: no cookies are used, authorization is per-request Bearer
const CORS_HEADERS: Record<string, string> = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers": "Authorization, Content-Type",
	// Server-Timing: step durations the app's cloud-timing trace reads
	"Access-Control-Expose-Headers": "Retry-After, Server-Timing",
};

function with_cors(response: Response, cors: Record<string, string> = CORS_HEADERS): Response {
	for (const [name, value] of Object.entries(cors)) {
		response.headers.set(name, value);
	}
	return response;
}

// Every request body on this API is a small JSON object (keys, ids, names);
// the default 128 MB ceiling only invites memory abuse. A chat request for
// the AI proxy carries images (512 px JPEG as data URLs), so the server takes
// up to AI_REQUEST_BODY_BYTES and every other route is held to the small
// ceiling by its declared length
const MAX_REQUEST_BODY_BYTES = 256 * 1024;
const AI_REQUEST_BODY_BYTES = 8 * 1024 * 1024;
const AI_CHAT_ROUTE = "POST /ai/v1/chat/completions";

const server = Bun.serve({
	port: env.port,
	maxRequestBodySize: AI_REQUEST_BODY_BYTES,
	async fetch(req, srv) {
		const url = new URL(req.url);
		// The public feedback form answers only the site and the desktop app
		// (feedback_origins.ts); every other route keeps CORS `*`
		const feedback_route = url.pathname === "/feedback";
		const origin = req.headers.get("Origin");
		const cors = feedback_route ? feedback_cors_headers(origin, env.feedback_origins) : CORS_HEADERS;
		const respond = (response: Response) => with_cors(response, cors);
		if (feedback_route && !feedback_origin_allowed(origin, env.feedback_origins)) {
			return respond(Response.json({ error: "origin not allowed" }, { status: 403 }));
		}

		if (req.method === "OPTIONS") {
			return respond(new Response(null, { status: 204 }));
		}

		const route = `${req.method} ${url.pathname}`;
		// Finalize waits for a copy inside the storage: about 50 ms per MB on B2
		// (measured 2026-11-23), so close to a minute for a 1 GB file, far past
		// Bun's default idle timeout. 240 s stays under Bun's 255 s ceiling and
		// above the copy's own 230 s, so the client gets an answer, not a drop
		if (route === "POST /finalize" || route === "POST /hub-preview/finalize") srv.timeout(req, 240);
		// a streamed answer can take a while: the provider's own limit decides
		if (route === AI_CHAT_ROUTE) srv.timeout(req, 240);
		if (route !== AI_CHAT_ROUTE && Number(req.headers.get("Content-Length") ?? 0) > MAX_REQUEST_BODY_BYTES) {
			return respond(Response.json({ error: "request too large" }, { status: 413 }));
		}
		const socket_address = srv.requestIP(req)?.address ?? null;
		// resolved once: the fences below and the egress visitor share must
		// agree on who the client is (see client_ip / TRUSTED_PROXY_HOPS)
		const ip = client_ip(req, socket_address, env.trusted_proxy_hops);
		const retry_after = enforce_rate_limits(limiter, req, route, ip);
		if (retry_after !== null) {
			return respond(
				Response.json(
					{ error: "rate limited" },
					{ status: 429, headers: { "Retry-After": String(retry_after) } },
				),
			);
		}

		try {
			switch (route) {
				case "GET /":
					return respond(Response.json({ ok: true, message: "pile-commander backend" }));
				case "GET /health":
					return respond(await health());
				case "GET /presign":
					return respond(
						await handle_download_presign(env, s3, req, meter, downloads, ip),
					);
				case "POST /presign/upload":
					return respond(await handle_upload_presign(env, s3, service, req));
				case "POST /presign/hub-preview-upload":
					return respond(await handle_hub_preview_upload(env, s3, service, req));
				case "GET /hub-preview":
					return respond(
						await handle_hub_preview_download(env, s3, req, meter, ip),
					);
				case "POST /hub-preview/finalize":
					return respond(await handle_hub_preview_finalize(env, s3, service, req));
				case "POST /finalize":
					return respond(await handle_finalize(env, s3, service, req));
				case "POST /blobs/copy-clones":
					return respond(await handle_copy_clones(env, s3, service, req));
				case "POST /account/delete":
					return respond(await handle_delete_account(env, req));
				case "POST /billing/webhook":
					return respond(await handle_polar_webhook(env, req));
				case "POST /billing/checkout":
					return respond(await handle_checkout(env, req, ip));
				case "POST /billing/portal":
					return respond(await handle_portal(env, req));
				case "GET /billing/plans":
					return respond(await handle_plans(env));
				case "POST /auth/send-email":
					return respond(await handle_send_email(env, req));
				case "POST /auth/before-user-created":
					return respond(await handle_before_user_created(env, req));
				case "POST /mail/plunk-events":
					return respond(await handle_plunk_events(env, req, service));
				case "POST /workspace/invite":
					return respond(await handle_workspace_invite(env, req, service));
				case "POST /feedback":
					return respond(await handle_feedback(env, req));
				case "GET /ai/v1/models":
					return respond(await handle_ai_models(ai_deps, req));
				case AI_CHAT_ROUTE:
					return respond(await handle_ai_chat(ai_deps, req));
				default:
					return respond(Response.json({ error: "not found" }, { status: 404 }));
			}
		} catch (err) {
			if (err instanceof ApiError) {
				return respond(
					Response.json(
						{ error: err.message, ...err.extra },
						{ status: err.status, headers: err.headers },
					),
				);
			}
			console.error("request failed:", err);
			ops_errors.note(route, err);
			return respond(Response.json({ error: "internal error" }, { status: 500 }));
		}
	},
});

console.log(`Listening on http://localhost:${server.port}`);
if (env.ai.measure) console.warn("[ai-measure] AI_MEASURE=on: /ai/v1 takes requests without an account and charges nothing. A local backend only");

const gc = env.background_workers && service ? start_gc_worker(env, s3, service) : null;
const deriv = env.background_workers && service ? start_derivative_worker(env, s3, service) : null;
const moderation = env.background_workers && service ? start_moderation_worker(env, service) : null;
if (!env.background_workers) {
	console.log("[workers] BACKGROUND_WORKERS=off — GC, reconcile, previews, moderation and egress are not running");
} else if (!service) {
	console.warn("[gc] SUPABASE_SERVICE_ROLE_KEY is not set — GC worker disabled");
	if (env.deriv.mode !== "off") {
		console.warn("[deriv] SUPABASE_SERVICE_ROLE_KEY is not set — preview worker disabled");
	}
	console.warn("[moderation] SUPABASE_SERVICE_ROLE_KEY is not set — Hub mail/digest disabled");
	console.warn("[egress] SUPABASE_SERVICE_ROLE_KEY is not set — egress meters disabled (public and .pile downloads are not counted)");
} else if (meter && downloads) {
	start_egress_worker(meter, downloads);
}
if (env.background_workers && service) start_feedback_worker(env, service);
if (env.background_workers && service) start_ops_worker(env, service, ops_errors);

// Render stops the old instance with SIGTERM and SIGKILLs it after the
// shutdown delay (30 s by default); without a handler Bun exits on the spot
// and cuts requests mid-flight. Instead: stop taking connections, let the
// requests in flight (/finalize, /blobs/copy-clones) finish and a running GC
// or reconcile tick settle, kill a preview's ffmpeg in flight (the blob stays
// pending, no attempt is burned), flush the egress meters after the requests
// that fed it, and exit before the SIGKILL. Whatever the deadline still cuts
// is idempotent (queue rows stay, reconcile re-runs daily, orphans are reaped)
const SHUTDOWN_DEADLINE_MS = 25_000;
process.once("SIGTERM", () => {
	console.log("[shutdown] SIGTERM: draining");
	const drained = Promise.allSettled([
		server.stop().then(() => Promise.all([meter?.flush(), downloads?.flush()])),
		gc?.stop(),
		deriv?.stop(),
		moderation?.stop() ?? Promise.resolve(),
	]);
	const deadline = new Promise<void>((resolve) => setTimeout(resolve, SHUTDOWN_DEADLINE_MS));
	void Promise.race([drained, deadline]).finally(() => process.exit(0));
});
