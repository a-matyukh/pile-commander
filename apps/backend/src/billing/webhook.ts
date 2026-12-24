import { ApiError, internal_error, service_client } from "../auth";
import type { Env } from "../env";
import { hook_secret_bytes, verify_standard_webhook } from "../mail";
import { PolarApi } from "./polar";
import { effective_state, type BillingState } from "./state";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a webhook may change for a customer; every other type is acknowledged and left alone */
export function handled_event(type: string): boolean {
	return (
		type.startsWith("subscription.")
		|| type === "order.paid"
		|| type === "order.refunded"
		|| type === "customer.deleted"
	);
}

/**
 * The AI credits an order brings, or null when it is not for AI credits: a
 * pack's own number, or for a top-up of any amount, the credits of what was
 * paid before tax (`net_amount`, cents)
 */
export function order_credits(env: Env, data: Record<string, unknown>): number | null {
	const product = order_product(data);
	if (!product) return null;
	const pack = env.polar.ai_packs.find((p) => p.product_id === product);
	if (pack) return pack.credits;
	if (env.polar.ai_starter?.product_id === product) return env.polar.ai_starter.credits;
	if (env.polar.ai_custom?.product_id === product) {
		const net = typeof data.net_amount === "number" ? data.net_amount : 0;
		return Math.floor(net * env.polar.ai_custom.credits_per_cent);
	}
	return null;
}

/** The product an order is for: `product_id`, or the `product` object */
export function order_product(data: Record<string, unknown>): string | null {
	if (typeof data.product_id === "string") return data.product_id;
	const product = data.product;
	if (product && typeof product === "object" && typeof (product as Record<string, unknown>).id === "string") {
		return (product as Record<string, unknown>).id as string;
	}
	return null;
}

/**
 * What a refund of a pack takes back: the refunded share of its credits
 * (a partial refund takes back part), all of them when Polar does not say.
 * Taken once per order: a later refund of the same order takes nothing more
 */
export function refunded_credits(data: Record<string, unknown>, credits: number): number {
	const total = data.total_amount;
	const refunded = data.refunded_amount;
	if (typeof total === "number" && total > 0 && typeof refunded === "number" && refunded >= 0) {
		return Math.min(credits, Math.ceil((credits * refunded) / total));
	}
	return credits;
}

/** Our user id, which checkout sets as Polar's external customer id */
export function customer_external_id(type: string, data: Record<string, unknown>): string | null {
	if (type === "customer.deleted") return typeof data.external_id === "string" ? data.external_id : null;
	const customer = data.customer;
	if (customer && typeof customer === "object") {
		const id = (customer as Record<string, unknown>).external_id;
		if (typeof id === "string") return id;
	}
	return null;
}

/** The trail row keeps only what explains the change: no email, address or card */
export function event_summary(type: string, data: Record<string, unknown>): Record<string, unknown> {
	const text = (value: unknown) => (typeof value === "string" ? value : null);
	return {
		type,
		subscription_id: type.startsWith("subscription.") ? text(data.id) : text(data.subscription_id),
		status: text(data.status),
		product_id: text(data.product_id),
	};
}

export type ApplyArgs = {
	owner: string;
	state: BillingState;
	synced_at: string;
	event_id: string;
	event: Record<string, unknown>;
};

/** The database calls of the webhook, so the tests can stand in for them */
export type BillingStore = {
	seen(event_id: string): Promise<boolean>;
	apply(args: ApplyArgs): Promise<string>;
	/** public.ai_grant_pack: idempotent by the order */
	grant_pack(owner: string, credits: number, ref: string): Promise<string>;
	/** public.ai_refund_pack: idempotent by the order's refund */
	refund_pack(owner: string, credits: number, ref: string): Promise<string>;
};

export function supabase_billing_store(env: Env): BillingStore {
	const db = service_client(env);
	return {
		async seen(event_id) {
			const { data, error } = await db
				.from("billing_events")
				.select("event_id")
				.eq("event_id", event_id)
				.maybeSingle();
			if (error) throw internal_error("billing event lookup", error);
			return data !== null;
		},
		async apply({ owner, state, synced_at, event_id, event }) {
			const { data, error } = await db.rpc("apply_billing_state", {
				p_owner: owner,
				p_plan: state.plan,
				p_status: state.status,
				p_interval: state.interval,
				p_period_end: state.period_end,
				p_cancel_at_period_end: state.cancel_at_period_end,
				p_subscription_id: state.subscription_id,
				p_synced_at: synced_at,
				p_event_id: event_id,
				p_event: event,
				p_next_plan: state.next_plan,
				p_next_plan_at: state.next_plan_at,
			});
			if (error) throw internal_error("billing state apply", error);
			return String(data);
		},
		async grant_pack(owner, credits, ref) {
			const { data, error } = await db.rpc("ai_grant_pack", { p_owner: owner, p_credits: credits, p_ref: ref });
			if (error) throw internal_error("ai pack grant", error);
			return String(data);
		},
		async refund_pack(owner, credits, ref) {
			const { data, error } = await db.rpc("ai_refund_pack", { p_owner: owner, p_credits: credits, p_ref: ref });
			if (error) throw internal_error("ai pack refund", error);
			return String(data);
		},
	};
}

export type WebhookDeps = {
	api?: Pick<PolarApi, "list_subscriptions">;
	store?: BillingStore;
	now?: () => Date;
};

// POST /billing/webhook — Polar, signed by Standard Webhooks. The event only
// says that something changed for a customer; the adapter then reads that
// customer's subscriptions back from Polar and applies what it reads, so
// late, repeated or reordered deliveries are harmless by construction (an
// older read never overwrites a newer one: apply_billing_state). A repeat of
// the same delivery (webhook-id) is answered without work. Failures answer
// 5xx so Polar delivers again; unknown event types answer 202
export async function handle_polar_webhook(env: Env, req: Request, deps: WebhookDeps = {}): Promise<Response> {
	if (!env.polar.webhook_secret || !env.polar.access_token || !env.supabase_service_role_key) {
		throw new ApiError(503, "billing webhook is not configured");
	}

	const raw = await req.text();
	const webhook_id = req.headers.get("webhook-id") ?? "";
	const signed = {
		id: webhook_id,
		timestamp: req.headers.get("webhook-timestamp") ?? "",
		signature: req.headers.get("webhook-signature") ?? "",
	};
	// Polar has two kinds of secret and its SDKs accept either key: Standard
	// Webhooks (whsec_ + base64, endpoints made since 8 September 2026) and
	// the older "Polar HMAC", whose key is the secret string itself — the form
	// `polar webhook listen` prints for local testing
	const keys: Buffer[] = [];
	try {
		keys.push(hook_secret_bytes(env.polar.webhook_secret, "billing webhook"));
	} catch {
		// not base64: only the string form can be the key
	}
	keys.push(Buffer.from(env.polar.webhook_secret.trim(), "utf8"));
	const verified = keys.some((key) => {
		try {
			verify_standard_webhook(raw, signed, key);
			return true;
		} catch {
			return false;
		}
	});
	if (!verified) throw new ApiError(401, "invalid webhook signature");

	let event: { type?: unknown; data?: unknown };
	try {
		event = JSON.parse(raw) as { type?: unknown; data?: unknown };
	} catch {
		throw new ApiError(400, "expected a JSON body");
	}
	const type = typeof event.type === "string" ? event.type : "";
	if (!handled_event(type)) return Response.json({ ok: true, ignored: type }, { status: 202 });

	const data = event.data && typeof event.data === "object" ? (event.data as Record<string, unknown>) : {};
	const owner = customer_external_id(type, data);
	if (!owner || !UUID_RE.test(owner)) {
		console.warn(`billing webhook: ${type} names no account of ours; ignored`);
		return Response.json({ ok: true, ignored: "no account" }, { status: 202 });
	}

	const event_id = `polar:${webhook_id}`;
	const store = deps.store ?? supabase_billing_store(env);

	// AI credits are one-time orders, not a subscription: paid and refunded
	// on their own, by the order's id, so a repeat changes nothing
	const credits_bought = type.startsWith("order.") ? order_credits(env, data) : null;
	if (credits_bought !== null && typeof data.id === "string") {
		if (type === "order.paid") {
			if (credits_bought <= 0) {
				console.error(`billing webhook: AI credits order ${data.id} names no amount; nothing granted`);
				return Response.json({ ok: true, ignored: "no amount" }, { status: 202 });
			}
			const result = await store.grant_pack(owner, credits_bought, `polar:order:${data.id}`);
			return Response.json({ ok: true, result, ai_pack: true });
		}
		const credits = refunded_credits(data, credits_bought);
		const result = credits > 0
			? await store.refund_pack(owner, credits, `polar:refund:${data.id}`)
			: "nothing";
		return Response.json({ ok: true, result, ai_pack: true });
	}
	// a paid subscription order says nothing the subscription events do not
	if (type === "order.paid") return Response.json({ ok: true, ignored: type }, { status: 202 });

	if (await store.seen(event_id)) return Response.json({ ok: true, duplicate: true });

	// the read time, taken before the read: whatever Polar answers is at least this fresh
	const synced_at = (deps.now ?? (() => new Date()))().toISOString();
	const api = deps.api ?? new PolarApi(env.polar);
	const state = effective_state(await api.list_subscriptions(owner), env.polar.products);
	if (state.unmapped.length > 0) {
		console.error(`billing webhook: paid subscription on a product this server does not map: ${state.unmapped.join(", ")}`);
	}

	const result = await store.apply({ owner, state, synced_at, event_id, event: event_summary(type, data) });
	return Response.json({ ok: true, result, plan: state.plan });
}
