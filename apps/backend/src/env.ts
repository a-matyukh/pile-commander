import { files_worker_from, type FilesWorkerConfig } from "./files_worker";
import { parse_feedback_origins } from "./feedback_origins";

export type PaidPlan = "pro" | "studio" | "max" | "ultra";
export type BillingInterval = "month" | "year";
export const PAID_PLANS: readonly PaidPlan[] = ["pro", "studio", "max", "ultra"];

/**
 * Polar, the merchant of record (billing/). Prices and product ids live in
 * Polar; which product is which of our plans lives here, one env var per
 * plan and interval (POLAR_PRODUCT_PRO_MONTH …); the limits of a plan live in
 * private.plan_defaults
 */
export type PolarEnv = {
	/** organization access token; unset → the billing routes answer 503 */
	access_token: string | null;
	/** the webhook endpoint's Standard Webhooks secret (`whsec_…`) */
	webhook_secret: string | null;
	/** `sandbox` → sandbox-api.polar.sh, anything else → api.polar.sh */
	server: "sandbox" | "production";
	/** pinned `Polar-Version` header: requests, responses and webhooks */
	api_version: string;
	/** product id → our plan and billing interval */
	products: Map<string, { plan: PaidPlan; interval: BillingInterval }>;
	/**
	 * AI credit packs: one-time products and the credits each brings,
	 * POLAR_AI_PACKS="prod_a:5000,prod_b:15000,prod_c:30000" (1 000 credits a
	 * dollar). Empty: no packs on sale
	 */
	ai_packs: { product_id: string; credits: number }[];
	/**
	 * POLAR_PRODUCT_AI_CUSTOM: a one-time "pay what you want" product, for a
	 * top-up of any amount; it brings AI_CREDITS_PER_DOLLAR (1 000) for every
	 * dollar paid before tax. Null: not on sale
	 */
	ai_custom: { product_id: string; credits_per_cent: number } | null;
	/**
	 * POLAR_AI_STARTER="prod_x:1500": the small one-time pack to try the AI
	 * with, sold once per account and only before any other credits purchase
	 * (billing/routes.ts). Not one of ai_packs: those are sold again and
	 * again, and the smallest of them is the default. Null: not on sale
	 */
	ai_starter: { product_id: string; credits: number } | null;
};

/** "prod_a:5000,prod_b:15000" → packs; malformed entries are dropped */
export function parse_ai_packs(raw: string | undefined): { product_id: string; credits: number }[] {
	return (raw ?? "").split(",").flatMap((entry) => {
		const [id, credits] = entry.trim().split(":");
		const n = Number(credits);
		return id?.trim() && Number.isInteger(n) && n > 0 ? [{ product_id: id.trim(), credits: n }] : [];
	});
}

export function polar_env(source: Record<string, string | undefined> = process.env): PolarEnv {
	const products = new Map<string, { plan: PaidPlan; interval: BillingInterval }>();
	for (const plan of PAID_PLANS) {
		for (const interval of ["month", "year"] as const) {
			const id = source[`POLAR_PRODUCT_${plan.toUpperCase()}_${interval.toUpperCase()}`]?.trim();
			if (id) products.set(id, { plan, interval });
		}
	}
	const custom_id = source.POLAR_PRODUCT_AI_CUSTOM?.trim() || null;
	const per_dollar = Number(source.AI_CREDITS_PER_DOLLAR?.trim());
	const credits_per_cent = (Number.isFinite(per_dollar) && per_dollar > 0 ? per_dollar : 1000) / 100;
	return {
		access_token: source.POLAR_ACCESS_TOKEN?.trim() || null,
		webhook_secret: source.POLAR_WEBHOOK_SECRET?.trim() || null,
		server: source.POLAR_SERVER?.trim() === "sandbox" ? "sandbox" : "production",
		api_version: source.POLAR_API_VERSION?.trim() || "2027-01",
		products,
		ai_packs: parse_ai_packs(source.POLAR_AI_PACKS),
		ai_custom: custom_id ? { product_id: custom_id, credits_per_cent } : null,
		ai_starter: parse_ai_packs(source.POLAR_AI_STARTER)[0] ?? null,
	};
}

/**
 * "Pile Commander AI" (ai/proxy.ts): the provider the proxy forwards to with
 * the product's key, the one model it allows, what that model costs and the
 * markup. The key lives only here, in the backend's environment: never in a
 * client build. Unset key → /ai/v1 answers 503
 */
export type AiEnv = {
	/** AI_PROVIDER_KEY: the product's key at the provider (Fireworks) */
	provider_key: string | null;
	/** AI_PROVIDER_URL: an OpenAI-compatible base, without the trailing slash */
	provider_url: string;
	/** AI_MODEL: the provider's model id; the client's own choice is ignored */
	model: string;
	/** AI_PRICE_IN_PER_M / AI_PRICE_OUT_PER_M: the provider's price, USD per million tokens */
	price_in_per_m: number;
	price_out_per_m: number;
	/** AI_MARKUP: what a `retail` account pays over the provider's price */
	markup: number;
	/** AI_MAX_TOKENS: the longest answer a request may ask for */
	max_tokens: number;
	/** AI_REASONING_EFFORT: sent to the provider; `none` answers without thinking first. Empty → not sent */
	reasoning_effort: string | null;
	/** AI_MEASURE=on: no account and no wallet, every request goes through and its cost is printed (a local backend only, never a server) */
	measure: boolean;
};

export function ai_env(source: Record<string, string | undefined> = process.env): AiEnv {
	const number_or = (name: string, fallback: number) => {
		const value = Number(source[name]?.trim());
		return Number.isFinite(value) && value > 0 ? value : fallback;
	};
	const effort = source.AI_REASONING_EFFORT;
	return {
		provider_key: source.AI_PROVIDER_KEY?.trim() || null,
		provider_url: (source.AI_PROVIDER_URL?.trim() || "https://api.fireworks.ai/inference/v1").replace(/\/+$/, ""),
		// 1017, not the cheaper 1214: on 2026-12-16 Fireworks answered 1214 (a
		// preview) in 30 s or not at all, 1017 in under a second
		model: source.AI_MODEL?.trim() || "accounts/fireworks/models/deepseek-v4p1-flash-1017",
		// DeepSeek V4.1 Flash 1017 on Fireworks, standard
		price_in_per_m: number_or("AI_PRICE_IN_PER_M", 0.3),
		price_out_per_m: number_or("AI_PRICE_OUT_PER_M", 1.2),
		markup: number_or("AI_MARKUP", 5),
		// the longest answer measured on real folders was ~370 tokens (2026-12-16)
		max_tokens: Math.floor(number_or("AI_MAX_TOKENS", 1500)),
		reasoning_effort: effort === undefined ? "none" : effort.trim() || null,
		measure: source.AI_MEASURE?.trim() === "on",
	};
}

/**
 * Which egress refusals are live (see egress.ts). `off` only counts and
 * alerts; `file_size` (the default) also refuses originals above
 * max_public_file_bytes to non-members; `all` adds the per-visitor share
 * and the monthly budget, and mails the owner when their budget pauses
 * media for visitors
 */
export type EgressMode = "off" | "file_size" | "all";

/** The operations watch (ops.ts): where its mail goes and when it writes */
export type OpsEnv = {
	/** OPS_ALERT_EMAIL, or MODERATION_DIGEST_EMAIL when unset; null → log only */
	alert_email: string | null;
	/** requests answered 500 (and unhandled rejections) in 10 minutes that are worth a mail */
	errors_per_window: number;
	database_alert_bytes: number;
	storage_alert_bytes: number;
	bounces_per_day: number;
};

export type EgressEnv = {
	mode: EgressMode;
	/** alert when an owner's bytes today reach this share of their monthly budget */
	alert_day_fraction: number;
	/** one visitor (IPv4 address / IPv6 /64) gets at most this share of an owner's monthly budget per UTC day */
	visitor_fraction: number;
	/** ops address for egress alerts; unset → Render log only */
	alert_email: string | null;
};

/**
 * Previews for non-members (see derivatives.ts). `off` — no worker; `generate`
 * — the worker fills entry_derivatives but GET /presign still signs
 * originals (measure coverage and cost with no visible change); `serve` —
 * non-members get the ready preview. Ship the client that renders posters
 * before switching to `serve`
 */
export type DerivMode = "off" | "generate" | "serve";

export type DerivEnv = {
	mode: DerivMode;
	cron: string;
	/** blobs per tick; processed one at a time */
	batch_size: number;
	/** transient failures before a blob is a dead letter */
	max_attempts: number;
	/** a failed blob waits this × its attempts */
	retry_backoff_minutes: number;
	/** a tick starts no new blob after this; keep it under the 25 s shutdown deadline */
	tick_budget_ms: number;
	/** long side of an image thumb, never upscaled */
	image_edge: number;
	image_quality: number;
	/** refuse images above this many pixels before a pixel buffer exists (RGBA = 4 B/px) */
	max_pixels: number;
	/** below this the original is served as is */
	min_source_bytes: number;
	/** images above this are not downloaded into the process at all */
	max_source_bytes: number;
	/** video posters through ffmpeg (preinstalled on Render's native runtimes) */
	video: boolean;
	ffmpeg_path: string;
	poster_edge: number;
	poster_quality: number;
	poster_timeout_ms: number;
	poster_seek_seconds: number;
	/** ffmpeg's stdout (one frame) above this kills the process */
	poster_max_output_bytes: number;
	/** lifetime of the URL ffmpeg reads the original through (Range requests) */
	source_presign_ttl_seconds: number;
};

export type Env = {
	port: number;
	supabase_url: string;
	supabase_publishable_key: string;
	/** only the GC worker needs it; without it the worker is disabled */
	supabase_service_role_key: string | null;
	/**
	 * GC, reconcile, previews, Hub mail and the egress flush. Off for a local
	 * process that still has the production service role: the HTTP routes stay
	 * up, and a second copy of those jobs does not run against the live project.
	 */
	background_workers: boolean;
	b2_endpoint: string;
	b2_region: string;
	b2_bucket: string;
	b2_key_id: string;
	b2_application_key: string;
	/** download (GET) presign lifetime — short: a leaked URL is a read capability */
	presign_get_ttl_seconds: number;
	/** upload (PUT) presign lifetime — must outlive a slow upload of max_file_bytes */
	presign_put_ttl_seconds: number;
	/**
	 * Sign the declared size into the upload URL (s3_presign.ts), so the
	 * storage refuses a body of any other size. On unless
	 * PRESIGN_PUT_SIGN_LENGTH=off: B2 enforces it (check:signed-length,
	 * passed 2026-11-24). Run that check before moving to another storage
	 */
	presign_put_sign_length: boolean;
	/**
	 * Download links through the files Worker instead of presigned storage
	 * URLs (files_worker.ts): FILES_WORKER_URL + FILES_TOKEN_SECRET. Unset,
	 * links stay presigned
	 */
	files_worker?: FilesWorkerConfig | null;
	/** /account/delete requires an authentication (amr timestamp) younger than this */
	account_delete_max_auth_age_seconds: number;
	/**
	 * How many proxies sit in front of this process (Render = 1). client_ip
	 * reads the x-forwarded-for entry this many hops from the RIGHT; everything
	 * to its left is client-supplied and must never reach a rate-limit bucket
	 */
	trusted_proxy_hops: number;
	/**
	 * Ceiling on the bytes /hub-preview/finalize copies out of staging. The
	 * effective cap is min(this, the 2 MB the DB enforces), so raising it alone
	 * changes nothing — record_hub_preview_upload would refuse the copy
	 */
	hub_preview_max_bytes: number;
	gc_cron: string;
	gc_batch_size: number;
	gc_max_attempts: number;
	/** queued blob deletions younger than this are not executed yet (recovery window) */
	gc_min_age_hours: number;
	/**
	 * Orphan reconciliation. Hourly by default: a presigned PUT cannot be
	 * bounded in size (Bun's presign signs no content-length), so the only
	 * control over an upload that is never finalized is how fast the diff
	 * against the bucket finds it. Back to daily if s3.list gets expensive
	 */
	reconcile_cron: string;
	/**
	 * Floor for the orphan cutoff. The effective grace is at least
	 * presign_put_ttl_seconds + 30 min, so an object can never be reaped while
	 * its upload URL is still usable (see reconcile in gc.ts)
	 */
	reconcile_grace_hours: number;
	/** the Polar adapter (billing/): checkout, portal, webhook, prices */
	polar: PolarEnv;
	/** "Pile Commander AI": the provider, model, prices and markup (ai/proxy.ts) */
	ai: AiEnv;
	/** Standard Webhooks secret for POST /auth/send-email (`v1,whsec_…`); unset → 503 */
	send_email_hook_secret: string | null;
	/** Standard Webhooks secret of the "Before User Created" hook (POST /auth/before-user-created) */
	signup_hook_secret: string | null;
	/** Cloudflare Turnstile secret; unset → the sign-up hook lets every sign-up through */
	turnstile_secret_key: string | null;
	/** Shared secret of the Plunk workflow webhook (POST /mail/plunk-events); unset → 503 */
	plunk_webhook_secret: string | null;
	/** Plunk secret API key (`sk_…`); unset → 503 on /auth/send-email */
	plunk_secret_key: string | null;
	plunk_from_email: string | null;
	plunk_from_name: string | null;
	/** Origin of the SPA for invite email links (`/invite/<token>`). Unset → pending invite mail 503s. */
	public_app_url: string | null;
	/** Public mailbox for Hub reports, appeals, and DMCA (also in owner emails). */
	abuse_email: string | null;
	/** Weekly Hub digest recipient (you). Unset → digest worker is idle. */
	moderation_digest_email: string | null;
	moderation_digest_cron: string;
	moderation_mail_cron: string;
	/**
	 * Origins allowed to POST /feedback: the site (landing and web app share
	 * pile-commander.app) and the Tauri webviews. FEEDBACK_ORIGINS, comma
	 * separated, replaces the list (add http://localhost:<port> for local dev)
	 */
	feedback_origins: string[];
	/** notes POST /feedback takes from everyone together in 24 hours */
	feedback_daily_max: number;
	/** screenshots it takes from everyone together in 24 hours (5 MB each at most) */
	feedback_daily_attachments_max: number;
	/** how long a note's screenshots are kept in Storage */
	feedback_attachment_days: number;
	/** A feedback note (its email and text) is deleted after this many days */
	feedback_note_days: number;
	egress: EgressEnv;
	ops: OpsEnv;
	deriv: DerivEnv;
};

function required(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required environment variable: ${name} (see .env.example)`);
	}
	return value;
}

function positive_int_or(name: string, fallback: number): number {
	const raw = process.env[name];
	if (!raw) return fallback;
	const value = Number(raw);
	if (!Number.isFinite(value) || value <= 0) {
		throw new Error(`Environment variable ${name} must be a positive number, got: "${raw}"`);
	}
	return Math.floor(value);
}

function non_negative_number_or(name: string, fallback: number): number {
	const raw = process.env[name];
	if (!raw) return fallback;
	const value = Number(raw);
	if (!Number.isFinite(value) || value < 0) {
		throw new Error(`Environment variable ${name} must be a non-negative number, got: "${raw}"`);
	}
	return value;
}

function fraction_or(name: string, fallback: number): number {
	const raw = process.env[name];
	if (!raw) return fallback;
	const value = Number(raw);
	if (!Number.isFinite(value) || value <= 0 || value > 1) {
		throw new Error(`Environment variable ${name} must be a fraction in (0, 1], got: "${raw}"`);
	}
	return value;
}

function int_in_range_or(name: string, fallback: number, min: number, max: number): number {
	const raw = process.env[name];
	if (!raw) return fallback;
	const value = Number(raw);
	if (!Number.isInteger(value) || value < min || value > max) {
		throw new Error(`Environment variable ${name} must be an integer in [${min}, ${max}], got: "${raw}"`);
	}
	return value;
}

function on_off_or(name: string, fallback: boolean): boolean {
	const raw = process.env[name]?.trim().toLowerCase();
	if (!raw) return fallback;
	if (raw === "on" || raw === "true" || raw === "1") return true;
	if (raw === "off" || raw === "false" || raw === "0") return false;
	throw new Error(`Environment variable ${name} must be on or off, got: "${raw}"`);
}

function deriv_mode(): DerivMode {
	const raw = process.env.DERIV_ENABLE?.trim().toLowerCase() || "off";
	if (raw === "off" || raw === "generate" || raw === "serve") return raw;
	throw new Error(`Environment variable DERIV_ENABLE must be off, generate or serve, got: "${raw}"`);
}

function egress_mode(): EgressMode {
	const raw = process.env.EGRESS_ENFORCE?.trim().toLowerCase() || "file_size";
	if (raw === "off" || raw === "file_size" || raw === "all") return raw;
	throw new Error(`Environment variable EGRESS_ENFORCE must be off, file_size or all, got: "${raw}"`);
}

export function load_env(): Env {
	return {
		port: positive_int_or("PORT", 3000),
		supabase_url: required("SUPABASE_URL"),
		supabase_publishable_key: required("SUPABASE_PUBLISHABLE_KEY"),
		supabase_service_role_key: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
		background_workers: on_off_or("BACKGROUND_WORKERS", true),
		b2_endpoint: required("B2_ENDPOINT"),
		b2_region: required("B2_REGION"),
		b2_bucket: required("B2_BUCKET"),
		b2_key_id: required("B2_KEY_ID"),
		b2_application_key: required("B2_APPLICATION_KEY"),
		// PRESIGN_TTL_SECONDS is the legacy single knob; the split ones win when set
		presign_get_ttl_seconds: positive_int_or(
			"PRESIGN_GET_TTL_SECONDS",
			positive_int_or("PRESIGN_TTL_SECONDS", 900),
		),
		presign_put_ttl_seconds: positive_int_or(
			"PRESIGN_PUT_TTL_SECONDS",
			positive_int_or("PRESIGN_TTL_SECONDS", 3600),
		),
		presign_put_sign_length: on_off_or("PRESIGN_PUT_SIGN_LENGTH", true),
		files_worker: files_worker_from(process.env),
		account_delete_max_auth_age_seconds: positive_int_or("ACCOUNT_DELETE_MAX_AUTH_AGE_SECONDS", 600),
		trusted_proxy_hops: positive_int_or("TRUSTED_PROXY_HOPS", 1),
		hub_preview_max_bytes: positive_int_or("HUB_PREVIEW_MAX_BYTES", 2 * 1024 * 1024),
		gc_cron: process.env.GC_CRON?.trim() || "*/5 * * * *",
		gc_batch_size: positive_int_or("GC_BATCH_SIZE", 100),
		gc_max_attempts: positive_int_or("GC_MAX_ATTEMPTS", 25),
		gc_min_age_hours: non_negative_number_or("GC_MIN_AGE_HOURS", 24),
		reconcile_cron: process.env.RECONCILE_CRON?.trim() || "17 * * * *",
		reconcile_grace_hours: positive_int_or("RECONCILE_GRACE_HOURS", 24),
		polar: polar_env(),
		ai: ai_env(),
		send_email_hook_secret: process.env.SEND_EMAIL_HOOK_SECRET?.trim() || null,
		signup_hook_secret: process.env.SIGNUP_HOOK_SECRET?.trim() || null,
		turnstile_secret_key: process.env.TURNSTILE_SECRET_KEY?.trim() || null,
		plunk_webhook_secret: process.env.PLUNK_WEBHOOK_SECRET?.trim() || null,
		plunk_secret_key: process.env.PLUNK_SECRET_KEY?.trim() || null,
		plunk_from_email: process.env.PLUNK_FROM_EMAIL?.trim() || null,
		plunk_from_name: process.env.PLUNK_FROM_NAME?.trim() || null,
		public_app_url: process.env.PUBLIC_APP_URL?.trim().replace(/\/$/, "") || null,
		// Where outside questions, reports and appeals go: one address for all
		abuse_email: process.env.ABUSE_EMAIL?.trim() || "support@kmcn-lab.com",
		moderation_digest_email: process.env.MODERATION_DIGEST_EMAIL?.trim() || null,
		moderation_digest_cron: process.env.MODERATION_DIGEST_CRON?.trim() || "0 9 * * 1",
		moderation_mail_cron: process.env.MODERATION_MAIL_CRON?.trim() || "* * * * *",
		feedback_origins: parse_feedback_origins(process.env.FEEDBACK_ORIGINS),
		feedback_daily_max: positive_int_or("FEEDBACK_DAILY_MAX", 300),
		feedback_daily_attachments_max: positive_int_or("FEEDBACK_DAILY_ATTACHMENTS_MAX", 200),
		feedback_attachment_days: positive_int_or("FEEDBACK_ATTACHMENT_DAYS", 90),
		feedback_note_days: positive_int_or("FEEDBACK_NOTE_DAYS", 365),
		ops: {
			alert_email: process.env.OPS_ALERT_EMAIL?.trim() || process.env.MODERATION_DIGEST_EMAIL?.trim() || null,
			errors_per_window: positive_int_or("OPS_ERRORS_PER_10_MIN", 5),
			// Supabase Pro comes with 8 GB of disk: write at three quarters
			database_alert_bytes: positive_int_or("OPS_DATABASE_ALERT_BYTES", 6 * 1024 ** 3),
			storage_alert_bytes: positive_int_or("OPS_STORAGE_ALERT_BYTES", 1024 ** 4),
			bounces_per_day: positive_int_or("OPS_BOUNCES_PER_DAY", 5),
		},
		egress: {
			mode: egress_mode(),
			alert_day_fraction: fraction_or("EGRESS_ALERT_DAY_FRACTION", 0.25),
			visitor_fraction: fraction_or("EGRESS_VISITOR_FRACTION", 0.05),
			alert_email: process.env.EGRESS_ALERT_EMAIL?.trim() || null,
		},
		deriv: {
			mode: deriv_mode(),
			cron: process.env.DERIV_CRON?.trim() || "*/1 * * * *",
			batch_size: int_in_range_or("DERIV_BATCH_SIZE", 4, 1, 100),
			max_attempts: positive_int_or("DERIV_MAX_ATTEMPTS", 5),
			retry_backoff_minutes: positive_int_or("DERIV_RETRY_BACKOFF_MINUTES", 60),
			tick_budget_ms: positive_int_or("DERIV_TICK_BUDGET_MS", 20_000),
			image_edge: int_in_range_or("DERIV_IMAGE_EDGE", 1600, 64, 4096),
			image_quality: int_in_range_or("DERIV_IMAGE_QUALITY", 78, 1, 100),
			max_pixels: positive_int_or("DERIV_MAX_PIXELS", 40_000_000),
			min_source_bytes: non_negative_number_or("DERIV_MIN_SOURCE_BYTES", 256 * 1024),
			max_source_bytes: positive_int_or("DERIV_MAX_SOURCE_BYTES", 64 * 1024 * 1024),
			video: on_off_or("DERIV_VIDEO", false),
			ffmpeg_path: process.env.FFMPEG_PATH?.trim() || "ffmpeg",
			poster_edge: int_in_range_or("DERIV_POSTER_EDGE", 1280, 64, 4096),
			poster_quality: int_in_range_or("DERIV_POSTER_QUALITY", 78, 1, 100),
			poster_timeout_ms: positive_int_or("DERIV_POSTER_TIMEOUT_MS", 20_000),
			poster_seek_seconds: non_negative_number_or("DERIV_POSTER_SEEK_SECONDS", 1),
			poster_max_output_bytes: positive_int_or("DERIV_POSTER_MAX_OUTPUT_BYTES", 8 * 1024 * 1024),
			source_presign_ttl_seconds: positive_int_or("DERIV_SOURCE_PRESIGN_TTL_SECONDS", 120),
		},
	};
}
