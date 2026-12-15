import { describe, expect, test } from "bun:test";
import { ApiError } from "../auth";
import { ai_env } from "../env";
import {
	estimate_input_tokens,
	handle_ai_chat,
	handle_ai_models,
	price_usage,
	type AiDeps,
	type AiStore,
	type ReserveResult,
	type Usage,
} from "./proxy";

const AI = ai_env({ AI_PROVIDER_KEY: "fw-test-key" });
const OWNER = "12121212-1212-4212-8212-121212121212";

type Recorded = {
	reserves: Array<{ owner: string; request_id: string; credits: number }>;
	settles: Array<{ request_id: string; model: string; usage: Usage }>;
	upstream: Array<{ url: string; body: Record<string, unknown>; auth: string | null }>;
};

function deps(options: {
	reserve?: ReserveResult;
	upstream?: () => Response;
	store?: AiStore | null;
	user_of?: AiDeps["user_of"];
} = {}): { deps: AiDeps; seen: Recorded } {
	const seen: Recorded = { reserves: [], settles: [], upstream: [] };
	const store: AiStore = {
		async reserve(owner, request_id, credits) {
			seen.reserves.push({ owner, request_id, credits });
			return options.reserve ?? { ok: true, access: "retail" };
		},
		async settle(request_id, model, usage) {
			seen.settles.push({ request_id, model, usage });
		},
	};
	return {
		seen,
		deps: {
			ai: AI,
			store: options.store === undefined ? store : options.store,
			user_of: options.user_of ?? (async () => OWNER),
			new_id: () => "req-1",
			fetch: (async (url: string, init: RequestInit) => {
				seen.upstream.push({
					url,
					body: JSON.parse(String(init.body)),
					auth: new Headers(init.headers).get("Authorization"),
				});
				return options.upstream
					? options.upstream()
					: Response.json({
						choices: [{ message: { content: "Hello" } }],
						usage: { prompt_tokens: 3000, completion_tokens: 500 },
						model: "accounts/fireworks/models/deepseek",
					});
			}) as unknown as typeof fetch,
		},
	};
}

function chat(body: Record<string, unknown>): Request {
	return new Request("http://local/ai/v1/chat/completions", {
		method: "POST",
		headers: { Authorization: "Bearer session", "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

const HELLO = { model: "whatever-the-client-says", messages: [{ role: "user", content: "Hi" }] };

async function refused(promise: Promise<unknown>): Promise<ApiError> {
	try {
		await promise;
	} catch (err) {
		if (err instanceof ApiError) return err;
		throw err;
	}
	throw new Error("expected a refusal");
}

describe("prices", () => {
	test("a typical action costs about 8 credits at the retail price, under 2 at cost, and is counted for a free account", () => {
		const retail = price_usage(AI, 3000, 500, "retail");
		expect(retail.cost_micros).toBe(1500);
		expect(retail.credits).toBe(8);
		expect(price_usage(AI, 3000, 500, "cost").credits).toBe(2);
		expect(price_usage(AI, 3000, 500, "free").credits).toBe(8);
	});

	test("any use costs at least one credit; nothing used costs nothing", () => {
		expect(price_usage(AI, 1, 0, "retail").credits).toBe(1);
		expect(price_usage(AI, 0, 0, "retail").credits).toBe(0);
	});

	test("the input estimate errs high and counts images", () => {
		const text = estimate_input_tokens([{ role: "user", content: "x".repeat(300) }]);
		expect(text).toBeGreaterThanOrEqual(100);
		const image = estimate_input_tokens([
			{ role: "user", content: [{ type: "image_url", image_url: { url: "data:image/jpeg;base64,AAAA" } }] },
		]);
		expect(image).toBeGreaterThanOrEqual(1500);
	});
});

describe("POST /ai/v1/chat/completions", () => {
	test("forwards with the product's key and model, reasoning off, and charges what was used", async () => {
		const { deps: d, seen } = deps();
		const response = await handle_ai_chat(d, chat({ ...HELLO, max_tokens: 800, temperature: 0.2 }));
		const json = (await response.json()) as { model: string; choices: unknown[] };
		expect(json.model).toBe("pile-commander");
		expect(seen.upstream[0].url).toBe("https://api.fireworks.ai/inference/v1/chat/completions");
		expect(seen.upstream[0].auth).toBe("Bearer fw-test-key");
		expect(seen.upstream[0].body.model).toBe(AI.model);
		expect(seen.upstream[0].body.reasoning_effort).toBe("none");
		expect(seen.upstream[0].body.max_tokens).toBe(800);
		expect(seen.upstream[0].body.temperature).toBe(0.2);
		// the hold covers the longest answer; the charge is what was used
		expect(seen.reserves[0]).toEqual({
			owner: OWNER,
			request_id: "req-1",
			credits: price_usage(AI, estimate_input_tokens(HELLO.messages), 800, "retail").credits,
		});
		expect(seen.settles).toHaveLength(1);
		expect(seen.settles[0].usage).toEqual({ tokens_in: 3000, tokens_out: 500, cost_micros: 1500, credits: 8 });
	});

	test("a cost-price account pays the provider's price, no markup", async () => {
		const { deps: d, seen } = deps({ reserve: { ok: true, access: "cost" } });
		await handle_ai_chat(d, chat(HELLO));
		expect(seen.settles[0].usage.credits).toBe(2);
	});

	test("the answer length is capped by the product, whatever the client asks", async () => {
		const { deps: d, seen } = deps();
		await handle_ai_chat(d, chat({ ...HELLO, max_tokens: 1_000_000 }));
		expect(seen.upstream[0].body.max_tokens).toBe(AI.max_tokens);
	});

	test("only messages, the length and the temperature reach the provider", async () => {
		const { deps: d, seen } = deps();
		await handle_ai_chat(d, chat({ ...HELLO, tools: [{ type: "function" }], user: "x", n: 5 }));
		expect(Object.keys(seen.upstream[0].body).sort()).toEqual(
			["max_tokens", "messages", "model", "reasoning_effort", "stream"].sort(),
		);
	});

	test("a wallet that cannot cover the longest answer gets a shorter one that fits", async () => {
		const seen: Recorded = { reserves: [], settles: [], upstream: [] };
		const base = deps().deps;
		let calls = 0;
		const d: AiDeps = {
			...base,
			store: {
				async reserve(owner, request_id, credits) {
					seen.reserves.push({ owner, request_id, credits });
					calls += 1;
					return calls === 1 ? { ok: false, reason: "insufficient", available: 4 } : { ok: true, access: "retail" };
				},
				async settle() {},
			},
			fetch: (async (url: string, init: RequestInit) => {
				seen.upstream.push({ url, body: JSON.parse(String(init.body)), auth: null });
				return Response.json({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
			}) as unknown as typeof fetch,
		};
		await handle_ai_chat(d, chat(HELLO));
		const fitted = seen.upstream[0].body.max_tokens as number;
		expect(fitted).toBeLessThan(AI.max_tokens);
		expect(fitted).toBeGreaterThanOrEqual(256);
		expect(seen.reserves[1].credits).toBeLessThanOrEqual(4);
	});

	test("an empty wallet is refused before anything is sent", async () => {
		const { deps: d, seen } = deps({ reserve: { ok: false, reason: "insufficient", available: 3 } });
		const err = await refused(handle_ai_chat(d, chat(HELLO)));
		expect(err.status).toBe(402);
		expect(err.message).toBe("insufficient_credits");
		expect(err.extra).toEqual({ available: 3 });
		expect(seen.upstream).toHaveLength(0);
	});

	test("a free account past its monthly cap is refused", async () => {
		const { deps: d } = deps({ reserve: { ok: false, reason: "free_cap" } });
		const err = await refused(handle_ai_chat(d, chat(HELLO)));
		expect(err.status).toBe(402);
		expect(err.message).toBe("free_cap");
	});

	test("a provider error gives everything back and does not show the provider's text", async () => {
		const { deps: d, seen } = deps({
			upstream: () => new Response("invalid api key fw-test-key for account 42", { status: 401 }),
		});
		const err = await refused(handle_ai_chat(d, chat(HELLO)));
		expect(err.status).toBe(502);
		expect(err.message).not.toContain("fw-test-key");
		expect(seen.settles[0].usage.credits).toBe(0);
	});

	test("without the provider key or the wallet the route is off", async () => {
		const off = deps({ store: null }).deps;
		expect((await refused(handle_ai_chat(off, chat(HELLO)))).status).toBe(503);
		const no_key = { ...deps().deps, ai: ai_env({}) };
		expect((await refused(handle_ai_chat(no_key, chat(HELLO)))).status).toBe(503);
	});

	test("a request without a valid session is refused", async () => {
		const { deps: d, seen } = deps({
			user_of: async () => {
				throw new ApiError(401, "invalid or expired token");
			},
		});
		expect((await refused(handle_ai_chat(d, chat(HELLO)))).status).toBe(401);
		expect(seen.reserves).toHaveLength(0);
	});

	test("malformed messages are refused", async () => {
		const { deps: d } = deps();
		expect((await refused(handle_ai_chat(d, chat({ messages: [] })))).status).toBe(400);
		expect((await refused(handle_ai_chat(d, chat({ messages: [{ role: "tool", content: "x" }] })))).status).toBe(400);
	});

	test("a streamed answer passes through untouched and is charged from its usage chunk", async () => {
		const events = [
			'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
			'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
			'data: {"choices":[],"usage":{"prompt_tokens":3000,"completion_tokens":500}}\n\n',
			"data: [DONE]\n\n",
		];
		const { deps: d, seen } = deps({
			upstream: () => new Response(new Blob(events).stream(), { headers: { "Content-Type": "text/event-stream" } }),
		});
		const response = await handle_ai_chat(d, chat({ ...HELLO, stream: true }));
		expect(seen.upstream[0].body.stream_options).toEqual({ include_usage: true });
		expect(await response.text()).toBe(events.join(""));
		expect(seen.settles).toHaveLength(1);
		expect(seen.settles[0].usage.credits).toBe(8);
	});

	test("a stream without usage is charged by an estimate of what was sent", async () => {
		const events = ['data: {"choices":[{"delta":{"content":"' + "x".repeat(300) + '"}}]}\n\n', "data: [DONE]\n\n"];
		const { deps: d, seen } = deps({ upstream: () => new Response(new Blob(events).stream()) });
		const response = await handle_ai_chat(d, chat({ ...HELLO, stream: true }));
		await response.text();
		expect(seen.settles[0].usage.tokens_out).toBe(100);
	});

	test("a stream the client drops is still settled once", async () => {
		const { deps: d, seen } = deps({
			upstream: () => new Response(new ReadableStream({
				start(controller) {
					controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n'));
				},
			})),
		});
		const response = await handle_ai_chat(d, chat({ ...HELLO, stream: true }));
		const reader = response.body!.getReader();
		await reader.read();
		await reader.cancel();
		expect(seen.settles).toHaveLength(1);
	});
});

describe("GET /ai/v1/models", () => {
	test("lists the one model under the product's name, for a signed-in account", async () => {
		const { deps: d } = deps();
		const response = await handle_ai_models(d, new Request("http://local/ai/v1/models"));
		expect(await response.json()).toEqual({
			object: "list",
			data: [{ id: "pile-commander", object: "model", owned_by: "pile-commander" }],
		});
	});
});
