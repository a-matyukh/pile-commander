import { computed, reactive } from 'vue'
import {
	fetch_ai_offers,
	go_to_polar,
	request_pack_checkout,
	SAVED_BEFORE_MAX_AGE_MS,
	StarterUsedError,
	type AiOffers,
	type CustomTopUp,
	type PackChoice,
	type PackPrice,
} from '@/services/billing'
import { is_desktop } from '@/isDesktop'
import { require_supabase } from '@/services/cloud/client'
import { parse_access, parse_wallet, type AiAccess, type AiLedgerRow, type AiWallet } from '@/services/ai/credits'

/**
 * The signed-in account's Pile Commander AI wallet, for the settings screen:
 * the balance (the plan's month and bought packs), how the account pays, the
 * last entries of its journal, and the pack on sale. Read under the
 * person's own session: RLS shows only their rows. Before the database has
 * the AI tables every read fails, and the screen says it is unavailable
 */
export const ai_wallet = reactive({
	loading: false,
	/** null until a read succeeded once */
	wallet: null as AiWallet | null,
	access: 'retail' as AiAccess,
	ledger: [] as AiLedgerRow[],
	/** everything bought so far (grants less refunds): the whole of the "bought" scale; 0 until read */
	bought_total: 0,
	/** packs on sale, smallest first */
	packs: [] as PackPrice[],
	/** a top-up of any amount, when on sale */
	custom: null as CustomTopUp | null,
	/** the starter pack, when on sale; shown only to an account that never bought credits */
	starter: null as PackPrice | null,
	/** ever bought credits, refunded or not; null while unknown */
	bought_before: null as boolean | null,
	/** which purchase is opening */
	buying_what: null as PackChoice | null,
	/** the last read failed (offline, or the database has no AI tables yet) */
	unavailable: false,
	buying: false,
	buy_failed: false,
	/** the backend refused a second starter pack */
	starter_used: false,
	/** back from Polar, or paying in the system browser: the credits have not landed yet */
	awaiting: false,
	/** credits that just landed, said on the screen until it closes */
	just_bought: null as number | null,
})

/**
 * The starter pack to offer: on sale, and surely the account's first
 * purchase. Not while the web app waits for credits already paid for: a
 * second click would pay twice. The desktop app waits from the moment the
 * browser opens, paid or not, so there it stays
 */
export const starter_offer = computed(() => {
	if (ai_wallet.bought_before !== false || (ai_wallet.awaiting && !is_desktop)) return null
	return ai_wallet.starter
})

const LEDGER_ROWS = 20
const NO_OFFERS: AiOffers = { packs: [], custom: null, starter: null }

type Purchase = { id: number; kind: 'pack_grant' | 'pack_refund'; pack_delta: number }

/** Every purchase and refund of credits, newest first */
function read_purchases() {
	return require_supabase()
		.from('ai_ledger')
		.select('id, kind, pack_delta')
		.in('kind', ['pack_grant', 'pack_refund'])
		.order('id', { ascending: false })
		.limit(1000)
}

/** The newest purchase the last read saw: a later one is the pack being paid for */
let last_purchase = 0

function newest_purchase(rows: Purchase[]): number {
	return rows.reduce((newest, row) => (row.kind === 'pack_grant' ? Math.max(newest, Number(row.id)) : newest), 0)
}

/**
 * The way to buying credits (ai_funnel_events): the screen opened, the ✨
 * menu saying "out of credits", "Top up" pressed. A purchase is the ledger's
 * pack_grant. A view counts once per half hour, so a person who keeps the
 * settings open is not counted twice; a failed write is dropped
 */
export type AiFunnelStep = 'screen_opened' | 'empty_menu_shown' | 'top_up_clicked'

const STEP_QUIET_MS = 30 * 60 * 1000
const last_step_at = new Map<AiFunnelStep, number>()

export function record_ai_step(step: AiFunnelStep, now = Date.now()): void {
	const last = last_step_at.get(step)
	if (step !== 'top_up_clicked' && last !== undefined && now - last < STEP_QUIET_MS) return
	last_step_at.set(step, now)
	void (async () => {
		try {
			const client = require_supabase()
			const { data } = await client.auth.getSession()
			const owner_id = data.session?.user.id
			if (!owner_id) return
			await client.from('ai_funnel_events').insert({ owner_id, step })
		} catch {
			// the funnel is a measure, never a reason for an error
		}
	})()
}

let loading: Promise<void> | null = null

/** Reads that overlap are one read */
export function load_ai_wallet(): Promise<void> {
	loading ??= read_ai_wallet().finally(() => { loading = null })
	return loading
}

async function read_ai_wallet(): Promise<void> {
	ai_wallet.loading = true
	try {
		const client = require_supabase()
		const [wallet, access, ledger, offers, bought] = await Promise.all([
			client.from('ai_wallets').select('plan_credits, plan_credits_until, pack_credits').maybeSingle(),
			client.from('billing_accounts').select('ai_access').maybeSingle(),
			client.from('ai_ledger')
				.select('id, kind, plan_delta, pack_delta, credits, created_at')
				.order('created_at', { ascending: false })
				.limit(LEDGER_ROWS),
			fetch_ai_offers().catch(() => NO_OFFERS),
			// a read that may fail without hiding the balance: the scale falls back to what is left
			read_purchases(),
		])
		if (wallet.error || ledger.error) throw wallet.error ?? ledger.error
		// no row yet: nothing granted or bought
		ai_wallet.wallet = parse_wallet(wallet.data) ?? { plan_credits: 0, plan_credits_until: null, pack_credits: 0 }
		ai_wallet.access = access.error ? 'retail' : parse_access((access.data as { ai_access?: unknown } | null)?.ai_access)
		ai_wallet.ledger = (ledger.data ?? []) as AiLedgerRow[]
		const purchases = bought.error ? null : (bought.data ?? []) as Purchase[]
		ai_wallet.bought_total = Math.max(0, (purchases ?? []).reduce((sum, row) => sum + (Number(row.pack_delta) || 0), 0))
		// a refund does not bring the starter back; unread is unknown, not "never"
		ai_wallet.bought_before = purchases && purchases.some(row => row.kind === 'pack_grant')
		if (purchases) last_purchase = newest_purchase(purchases)
		ai_wallet.packs = offers.packs
		ai_wallet.custom = offers.custom
		ai_wallet.starter = offers.starter
		ai_wallet.unavailable = false
	} catch (error) {
		console.error('[ai] wallet', error)
		ai_wallet.unavailable = true
	} finally {
		ai_wallet.loading = false
	}
}

/** Polar's checkout for credits; the web app comes back with ?billing=credits (store/billing.ts) */
export async function buy_ai_pack(pack: PackChoice): Promise<void> {
	if (ai_wallet.buying) return
	ai_wallet.buying = true
	ai_wallet.buying_what = pack
	ai_wallet.buy_failed = false
	ai_wallet.starter_used = false
	ai_wallet.just_bought = null
	record_ai_step('top_up_clicked')
	try {
		const url = await request_pack_checkout(pack)
		// the system browser pays while this window waits; the web app leaves and comes back
		if (is_desktop) wait_for_purchase(last_purchase)
		else remember_purchase()
		await go_to_polar(url)
	} catch (error) {
		if (error instanceof StarterUsedError) {
			// bought in another window: the read takes the card away
			ai_wallet.starter_used = true
			void load_ai_wallet()
			return
		}
		console.error('[ai] pack checkout', error)
		forget_ai_purchase()
		ai_wallet.buy_failed = true
	} finally {
		ai_wallet.buying = false
		ai_wallet.buying_what = null
	}
}

/* ---- after a checkout: read the journal until the webhook has added the credits ---- */

/** How long a payment is waited for, as for a plan (store/billing.ts) */
const PATIENCE_MS = 30 * 60 * 1000
/** One round of reads: the webhook lands a second or two after Polar is done */
const BURST_TRIES = 20
const BURST_EVERY_MS = 1_500

let pending: { after: number; until: number } | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function wait_for_purchase(after: number): void {
	pending = { after, until: Date.now() + PATIENCE_MS }
	ai_wallet.awaiting = true
}

/** Nothing is waited for any more: the credits landed, or another account signed in */
export function forget_ai_purchase(): void {
	pending = null
	ai_wallet.awaiting = false
	ai_wallet.just_bought = null
	if (timer) clearTimeout(timer)
	timer = null
}

/** Reads the journal a few times for a purchase newer than the last one known before paying */
export async function check_ai_purchase(tries = BURST_TRIES): Promise<void> {
	if (timer) clearTimeout(timer)
	timer = null
	const state = pending
	if (!state) return
	const { data, error } = await read_purchases()
	if (pending !== state) return
	const landed = error ? [] : ((data ?? []) as Purchase[]).filter(row => row.kind === 'pack_grant' && Number(row.id) > state.after)
	if (landed.length > 0) {
		pending = null
		// a read already on its way may have missed the purchase
		if (loading) await loading
		await load_ai_wallet()
		forget_ai_purchase()
		ai_wallet.just_bought = landed.reduce((sum, row) => sum + Number(row.pack_delta), 0)
		return
	}
	if (Date.now() > state.until) {
		forget_ai_purchase()
		return
	}
	if (tries > 1) timer = setTimeout(() => void check_ai_purchase(tries - 1), BURST_EVERY_MS)
}

/** The credits screen opened, or its window came back: the balance first, then the purchase it waits for */
export async function refresh_ai_wallet(): Promise<void> {
	await load_ai_wallet()
	await check_ai_purchase()
}

/** The credits screen closed: what it said is said */
export function clear_ai_purchase_notes(): void {
	ai_wallet.just_bought = null
	ai_wallet.starter_used = false
	ai_wallet.buy_failed = false
}

/* The web app pays in its own tab: the newest purchase known before leaving
   is kept for the tab's session, so the return can tell the new one */
const SAVED_PURCHASE_KEY = 'pile_commander_ai_purchase_before'

function remember_purchase(): void {
	try {
		sessionStorage.setItem(SAVED_PURCHASE_KEY, JSON.stringify({ after: last_purchase, at: Date.now() }))
	} catch {
		// no storage: the return shows the balance as it reads it
	}
}

function take_remembered(): number | null {
	try {
		const raw = sessionStorage.getItem(SAVED_PURCHASE_KEY)
		sessionStorage.removeItem(SAVED_PURCHASE_KEY)
		const { after, at } = (JSON.parse(raw ?? 'null') ?? {}) as { after?: unknown; at?: unknown }
		return typeof after === 'number' && typeof at === 'number' && Date.now() - at <= SAVED_BEFORE_MAX_AGE_MS ? after : null
	} catch {
		return null
	}
}

/**
 * The web app is back from Polar: `paid`, the credits are waited for (the
 * screen, opened next, does the reading); otherwise the checkout was left
 */
export function resume_ai_purchase(paid: boolean): void {
	const after = take_remembered()
	if (paid && after !== null) wait_for_purchase(after)
}
