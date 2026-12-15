/**
 * Pile Commander AI credits, as the app shows them (pile-commander-product
 * «Разработка/ИИ — кредиты»). 1 credit = $0.001 at the retail price; what a
 * request really costs is the backend's to decide (apps/backend/src/ai).
 * The app only reads the wallet and turns credits into "≈ N actions".
 */

/**
 * What an action costs at the retail price, rounded up: measured on real
 * folders on 2026-12-16 a folder action (summary, sort, ideas) took 2–5
 * credits, about 3 as a rule, and a name 1. A large folder with many images
 * can take ~20; the "≈ N actions" a person sees errs on the safe side
 */
export const CREDITS_PER_ACTION = 4

/** each paid plan's monthly allowance (private.ai_plan_credits) */
export const PLAN_CREDITS: Record<string, number> = { pro: 4500, studio: 7000, max: 11500, ultra: 18000 }

export type AiAccess = 'retail' | 'cost' | 'free'

export type AiWallet = {
	plan_credits: number
	plan_credits_until: string | null
	pack_credits: number
}

export type AiLedgerKind = 'plan_grant' | 'pack_grant' | 'pack_refund' | 'spend' | 'free_use' | 'adjust'

export type AiLedgerRow = {
	id: number
	kind: AiLedgerKind
	plan_delta: number
	pack_delta: number
	credits: number
	created_at: string
}

/** The plan's allowance counts only while its month runs */
export function plan_credits_now(wallet: AiWallet | null, now = Date.now()): number {
	if (!wallet?.plan_credits_until) return 0
	return Date.parse(wallet.plan_credits_until) > now ? wallet.plan_credits : 0
}

export function credits_available(wallet: AiWallet | null, now = Date.now()): number {
	return plan_credits_now(wallet, now) + (wallet?.pack_credits ?? 0)
}

/** "≈ N actions": rounded down, so the promise holds */
export function actions_for(credits: number): number {
	return Math.max(0, Math.floor(credits / CREDITS_PER_ACTION))
}

/** "≈ N actions" on a plan card: rounded down to tens, a round number that still holds */
export function card_actions(credits: number): number {
	return Math.floor(actions_for(credits) / 10) * 10
}

/** What a journal row did to the balance, signed: a spend is negative, free use moves nothing */
export function ledger_change(row: AiLedgerRow): number {
	return row.plan_delta + row.pack_delta
}

export function parse_wallet(value: unknown): AiWallet | null {
	if (!value || typeof value !== 'object') return null
	const row = value as Record<string, unknown>
	const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0)
	return {
		plan_credits: number(row.plan_credits),
		plan_credits_until: typeof row.plan_credits_until === 'string' ? row.plan_credits_until : null,
		pack_credits: number(row.pack_credits),
	}
}

export function parse_access(value: unknown): AiAccess {
	return value === 'free' || value === 'cost' ? value : 'retail'
}
