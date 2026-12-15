import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "../auth";
import type { AiEnv } from "../env";

/**
 * "Pile Commander AI": an OpenAI-compatible /ai/v1 the app talks to with the
 * person's session instead of a key. The proxy forwards a chat request to the
 * provider with the product's key and the one model it allows, and pays for
 * it from the account's AI wallet (pile-commander-product «Разработка/ИИ —
 * кредиты»):
 *
 * 1. reserve the most a request can cost (its input and its longest answer)
 *    — public.ai_reserve refuses when the wallet holds less;
 * 2. forward, streaming the answer through untouched;
 * 3. settle what the provider reported in `usage` — public.ai_settle gives
 *    the rest back. A request the proxy loses (a crash) is released by the
 *    database after half an hour.
 *
 * Whether an account pays the markup, the cost price or nothing
 * (billing_accounts.ai_access) is decided by the database for the user of a
 * verified token: nothing in the request or the client build can change it.
 */

/** 1 credit = $0.001 at the retail price, so a credit is 1000 micro-dollars */
const MICROS_PER_CREDIT = 1000;
/** what an image counts for before the provider says: generous, it is given back */
const IMAGE_TOKENS_ESTIMATE = 1500;
/** how long the provider may take to start answering (a streamed answer then runs on) */
const UPSTREAM_START_TIMEOUT_MS = 60_000;
/** characters per token, rounded down so the estimate errs high */
const CHARS_PER_TOKEN = 3;

export type AiAccess = "retail" | "cost" | "free";

export type ReserveResult =
	| { ok: true; access: AiAccess }
	| { ok: false; reason: "insufficient" | "free_cap" | "no_account" | "duplicate"; available?: number };

export type Usage = {
	tokens_in: number;
	tokens_out: number;
	cost_micros: number;
	credits: number;
};

export type AiStore = {
	reserve(owner: string, request_id: string, credits: number): Promise<ReserveResult>;
	settle(request_id: string, model: string, usage: Usage): Promise<void>;
};

export type AiDeps = {
	ai: AiEnv;
	store: AiStore | null;
	/** the verified user id of the request's bearer token (throws 401) */
	user_of: (req: Request) => Promise<string>;
	fetch: typeof fetch;
	new_id: () => string;
};

/** The wallet through the service role: public.ai_reserve / public.ai_settle */
export function supabase_ai_store(service: SupabaseClient): AiStore {
	return {
		async reserve(owner, request_id, credits) {
			const { data, error } = await service.rpc("ai_reserve", {
				p_owner: owner,
				p_request: request_id,
				p_credits: credits,
			});
			if (error) {
				console.error("ai_reserve:", error.message);
				throw new ApiError(500, "ai reserve failed");
			}
			const result = data as { ok: boolean; access?: AiAccess; reason?: string; available?: number };
			if (result.ok) return { ok: true, access: result.access ?? "retail" };
			return {
				ok: false,
				reason: (result.reason ?? "insufficient") as Exclude<ReserveResult, { ok: true }>["reason"],
				available: result.available,
			};
		},
		async settle(request_id, model, usage) {
			const { error } = await service.rpc("ai_settle", {
				p_request: request_id,
				p_credits: usage.credits,
				p_model: model,
				p_tokens_in: usage.tokens_in,
				p_tokens_out: usage.tokens_out,
				p_cost_micros: usage.cost_micros,
			});
			// the hold is given back by the database's own cleanup
			if (error) console.error("ai_settle:", error.message);
		},
	};
}

/**
 * AI_MEASURE=on, a local backend only: no wallet at all. Every request is
 * let through and its tokens, cost and credits are printed, nothing of its
 * content. For measuring what the app's actions really cost before launch
 */
export function measure_ai_store(): AiStore {
	return {
		async reserve() {
			return { ok: true, access: "retail" };
		},
		async settle(_request_id, model, usage) {
			console.log(`[ai-measure] ${JSON.stringify({ model, ...usage })}`);
		},
	};
}

/**
 * What tokens cost in micro-dollars, and in credits for this access. A
 * `free` account is measured at the retail price: its monthly cap counts
 * credits the way everyone else spends them
 */
export function price_usage(ai: AiEnv, tokens_in: number, tokens_out: number, access: AiAccess): Usage {
	const cost_micros = Math.ceil(tokens_in * ai.price_in_per_m + tokens_out * ai.price_out_per_m);
	const markup = access === "cost" ? 1 : ai.markup;
	const credits = tokens_in + tokens_out > 0 ? Math.max(1, Math.ceil((cost_micros * markup) / MICROS_PER_CREDIT)) : 0;
	return { tokens_in, tokens_out, cost_micros, credits };
}

type ChatMessage = { role: string; content: unknown };

type ChatBody = {
	messages: ChatMessage[];
	max_tokens?: number;
	temperature?: number;
	stream?: boolean;
};

function parse_chat_body(value: unknown): ChatBody {
	if (!value || typeof value !== "object") throw new ApiError(400, "invalid request");
	const body = value as Record<string, unknown>;
	const messages = body.messages;
	if (!Array.isArray(messages) || messages.length === 0 || messages.length > 200) {
		throw new ApiError(400, "messages are required");
	}
	for (const message of messages) {
		if (!message || typeof message !== "object") throw new ApiError(400, "invalid message");
		const role = (message as ChatMessage).role;
		if (role !== "system" && role !== "user" && role !== "assistant") throw new ApiError(400, "invalid message role");
		const content = (message as ChatMessage).content;
		if (typeof content !== "string" && !Array.isArray(content)) throw new ApiError(400, "invalid message content");
	}
	const max_tokens = typeof body.max_tokens === "number" && body.max_tokens > 0 ? Math.floor(body.max_tokens) : undefined;
	const temperature = typeof body.temperature === "number" ? body.temperature : undefined;
	return { messages: messages as ChatMessage[], max_tokens, temperature, stream: body.stream === true };
}

/** The shortest answer worth asking for when the wallet cannot cover a longer one */
export const MIN_ANSWER_TOKENS = 256;

/** The longest answer `credits` pay for, at the retail price, after the input */
export function answer_tokens_for(ai: AiEnv, tokens_in: number, credits: number): number {
	const micros_left = (credits * MICROS_PER_CREDIT) / ai.markup - tokens_in * ai.price_in_per_m;
	return Math.max(0, Math.floor(micros_left / ai.price_out_per_m));
}

/** An upper estimate of the input, before the provider counts it */
export function estimate_input_tokens(messages: ChatMessage[]): number {
	let chars = 0;
	let images = 0;
	for (const message of messages) {
		if (typeof message.content === "string") {
			chars += message.content.length;
			continue;
		}
		for (const part of message.content as Array<Record<string, unknown>>) {
			if (part?.type === "text" && typeof part.text === "string") chars += part.text.length;
			else if (part?.type === "image_url") images += 1;
		}
	}
	return Math.ceil(chars / CHARS_PER_TOKEN) + images * IMAGE_TOKENS_ESTIMATE + messages.length * 8;
}

/** GET /ai/v1/models: the one model there is, under the product's name */
export async function handle_ai_models(deps: AiDeps, req: Request): Promise<Response> {
	await deps.user_of(req);
	return Response.json({
		object: "list",
		data: [{ id: "pile-commander", object: "model", owned_by: "pile-commander" }],
	});
}

function refusal(result: Exclude<ReserveResult, { ok: true }>): ApiError {
	switch (result.reason) {
		case "insufficient":
			return new ApiError(402, "insufficient_credits", { available: result.available ?? 0 });
		case "free_cap":
			return new ApiError(402, "free_cap");
		case "no_account":
			return new ApiError(403, "no account");
		default:
			return new ApiError(409, "duplicate request");
	}
}

/** The provider's refusal, without its text: it may name our key or account */
function upstream_error(status: number): ApiError {
	if (status === 429) return new ApiError(429, "provider busy");
	if (status === 400 || status === 413 || status === 422) return new ApiError(400, "provider refused the request");
	return new ApiError(502, "provider error");
}

type UsageJson = { prompt_tokens?: number; completion_tokens?: number } | null | undefined;

/** POST /ai/v1/chat/completions */
export async function handle_ai_chat(deps: AiDeps, req: Request): Promise<Response> {
	const { ai, store } = deps;
	if (!ai.provider_key || !store) throw new ApiError(503, "ai unavailable");
	const owner = await deps.user_of(req);
	let raw: unknown;
	try {
		raw = await req.json();
	} catch {
		throw new ApiError(400, "invalid json");
	}
	const body = parse_chat_body(raw);
	let max_tokens = Math.min(body.max_tokens ?? ai.max_tokens, ai.max_tokens);
	const input_estimate = estimate_input_tokens(body.messages);

	let request_id = deps.new_id();
	// the most this can cost, at the retail price: a cost-price account gets the difference back
	let reserved = await store.reserve(owner, request_id, price_usage(ai, input_estimate, max_tokens, "retail").credits);
	// Less in the wallet than the longest answer would cost: a shorter answer
	// that fits the balance, rather than a refusal (most answers are a few
	// hundred tokens). Below MIN_ANSWER_TOKENS it is refused
	if (!reserved.ok && reserved.reason === "insufficient" && (reserved.available ?? 0) > 0) {
		const fits = answer_tokens_for(ai, input_estimate, reserved.available ?? 0);
		if (fits >= MIN_ANSWER_TOKENS) {
			max_tokens = Math.min(max_tokens, fits);
			request_id = deps.new_id();
			reserved = await store.reserve(owner, request_id, price_usage(ai, input_estimate, max_tokens, "retail").credits);
		}
	}
	if (!reserved.ok) throw refusal(reserved);
	const access = reserved.access;

	let settled = false;
	const settle = async (tokens_in: number, tokens_out: number) => {
		if (settled) return;
		settled = true;
		await store.settle(request_id, ai.model, price_usage(ai, tokens_in, tokens_out, access));
	};
	const from_usage = (usage: UsageJson, fallback_out: number) =>
		settle(
			usage?.prompt_tokens ?? input_estimate,
			usage?.completion_tokens ?? fallback_out,
		);

	const upstream_body: Record<string, unknown> = {
		model: ai.model,
		messages: body.messages,
		max_tokens,
		stream: body.stream,
	};
	if (body.temperature !== undefined) upstream_body.temperature = body.temperature;
	if (ai.reasoning_effort) upstream_body.reasoning_effort = ai.reasoning_effort;
	if (body.stream) upstream_body.stream_options = { include_usage: true };

	const abort = new AbortController();
	req.signal?.addEventListener("abort", () => abort.abort(), { once: true });
	let upstream: Response;
	// a provider that does not start answering is given up on, not waited for
	// (a new model at Fireworks hung for minutes under load, 2026-12-16)
	let timed_out = false;
	const timer = setTimeout(() => {
		timed_out = true;
		abort.abort();
	}, UPSTREAM_START_TIMEOUT_MS);
	try {
		upstream = await deps.fetch(`${ai.provider_url}/chat/completions`, {
			method: "POST",
			headers: { Authorization: `Bearer ${ai.provider_key}`, "Content-Type": "application/json" },
			body: JSON.stringify(upstream_body),
			signal: abort.signal,
		});
	} catch (err) {
		await settle(0, 0);
		if (timed_out) {
			console.error("ai upstream: no answer in time");
			throw new ApiError(504, "provider did not respond in time");
		}
		console.error("ai upstream:", err instanceof Error ? err.message : err);
		throw new ApiError(502, "provider unreachable");
	} finally {
		clearTimeout(timer);
	}
	if (!upstream.ok) {
		await settle(0, 0);
		// the status only: the provider's text may quote the request, and
		// nothing of a request is kept (zero data retention, SECURITY.md)
		await upstream.body?.cancel().catch(() => {});
		console.error("ai upstream status:", upstream.status);
		throw upstream_error(upstream.status);
	}

	if (!body.stream || !upstream.body) {
		const json = (await upstream.json()) as Record<string, unknown> & { usage?: UsageJson };
		const choices = json.choices as Array<{ message?: { content?: string } }> | undefined;
		const text = choices?.[0]?.message?.content ?? "";
		await from_usage(json.usage, Math.ceil(text.length / CHARS_PER_TOKEN));
		return Response.json({ ...json, model: "pile-commander" });
	}

	// Stream the answer through as it comes; read `usage` from the last
	// chunk on the way. Settle once, whether it ends, fails or is cancelled
	let usage: UsageJson = null;
	let out_chars = 0;
	let buffer = "";
	const decoder = new TextDecoder();
	const watch = (chunk: Uint8Array) => {
		buffer += decoder.decode(chunk, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines) {
			const data = line.startsWith("data:") ? line.slice(5).trim() : "";
			if (!data || data === "[DONE]") continue;
			try {
				const event = JSON.parse(data) as { usage?: UsageJson; choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }> };
				if (event.usage) usage = event.usage;
				const delta = event.choices?.[0]?.delta;
				out_chars += (delta?.content?.length ?? 0) + (delta?.reasoning_content?.length ?? 0);
			} catch {
				// a line split oddly: the bytes still go through
			}
		}
	};
	const finish = () => from_usage(usage, Math.ceil(out_chars / CHARS_PER_TOKEN));

	const reader = upstream.body.getReader();
	const stream = new ReadableStream<Uint8Array>({
		async pull(controller) {
			try {
				const { done, value } = await reader.read();
				if (done) {
					await finish();
					controller.close();
					return;
				}
				watch(value);
				controller.enqueue(value);
			} catch (err) {
				await finish();
				controller.error(err);
			}
		},
		async cancel() {
			abort.abort();
			await reader.cancel().catch(() => {});
			await finish();
		},
	});
	return new Response(stream, {
		status: 200,
		headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
	});
}
