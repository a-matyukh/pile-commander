import { reactive } from 'vue'
import { fetch_ai_offers, go_to_polar, request_pack_checkout, type CustomTopUp, type PackPrice } from '@/services/billing'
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
	/** which purchase is opening: a pack's credits, or 'custom' */
	buying_what: null as number | 'custom' | null,
	/** the last read failed (offline, or the database has no AI tables yet) */
	unavailable: false,
	buying: false,
	buy_failed: false,
})

const LEDGER_ROWS = 20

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

export async function load_ai_wallet(): Promise<void> {
	if (ai_wallet.loading) return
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
			fetch_ai_offers().catch(() => ({ packs: [], custom: null })),
			// a read that may fail without hiding the balance: the scale falls back to what is left
			client.from('ai_ledger').select('pack_delta').in('kind', ['pack_grant', 'pack_refund']).limit(1000),
		])
		if (wallet.error || ledger.error) throw wallet.error ?? ledger.error
		// no row yet: nothing granted or bought
		ai_wallet.wallet = parse_wallet(wallet.data) ?? { plan_credits: 0, plan_credits_until: null, pack_credits: 0 }
		ai_wallet.access = access.error ? 'retail' : parse_access((access.data as { ai_access?: unknown } | null)?.ai_access)
		ai_wallet.ledger = (ledger.data ?? []) as AiLedgerRow[]
		ai_wallet.bought_total = bought.error
			? 0
			: Math.max(0, ((bought.data ?? []) as { pack_delta: number }[]).reduce((sum, row) => sum + (Number(row.pack_delta) || 0), 0))
		ai_wallet.packs = offers.packs
		ai_wallet.custom = offers.custom
		ai_wallet.unavailable = false
	} catch (error) {
		console.error('[ai] wallet', error)
		ai_wallet.unavailable = true
	} finally {
		ai_wallet.loading = false
	}
}

/** Polar's checkout for a pack or a top-up of any amount; the web app comes back with ?billing=credits */
export async function buy_ai_pack(pack: number | 'custom'): Promise<void> {
	if (ai_wallet.buying) return
	ai_wallet.buying = true
	ai_wallet.buying_what = pack
	ai_wallet.buy_failed = false
	record_ai_step('top_up_clicked')
	try {
		await go_to_polar(await request_pack_checkout(pack))
	} catch (error) {
		console.error('[ai] pack checkout', error)
		ai_wallet.buy_failed = true
	} finally {
		ai_wallet.buying = false
		ai_wallet.buying_what = null
	}
}
