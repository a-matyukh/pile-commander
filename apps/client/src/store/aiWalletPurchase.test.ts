import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

/** The account's journal and what Polar sells, as the store reads them */
const db = vi.hoisted(() => ({
	ledger: [] as { id: number; kind: string; pack_delta: number }[],
	ledger_fails: false,
}))
const backend = vi.hoisted(() => ({ checkout_status: 200, went_to: [] as string[], bodies: [] as unknown[] }))

vi.mock('@/services/cloud/client', () => {
	const table = (name: string) => {
		let purchases = false
		const query: Record<string, unknown> = {
			insert: async () => ({ error: null }),
			maybeSingle: async () => ({
				data: name === 'ai_wallets'
					? { plan_credits: 0, plan_credits_until: null, pack_credits: db.ledger.reduce((sum, row) => sum + row.pack_delta, 0) }
					: { ai_access: 'retail' },
				error: null,
			}),
			then: (done: (value: unknown) => unknown) => Promise.resolve(
				purchases && db.ledger_fails
					? { data: null, error: new Error('offline') }
					: { data: [...db.ledger].sort((a, b) => b.id - a.id), error: null },
			).then(done),
		}
		for (const step of ['select', 'order', 'limit']) query[step] = () => query
		query.in = () => { purchases = true; return query }
		return query
	}
	return {
		require_supabase: () => ({
			auth: { getSession: async () => ({ data: { session: { access_token: 't', user: { id: 'u1' } } } }) },
			from: table,
		}),
		backend_url: 'http://localhost:3000',
	}
})
vi.mock('@/services/billing', async (original) => ({
	...await original<typeof import('@/services/billing')>(),
	go_to_polar: async (url: string) => { backend.went_to.push(url) },
}))

const STARTER = { credits: 1500, amount: 200, currency: 'usd' }

beforeEach(() => {
	vi.resetModules()
	vi.useFakeTimers()
	sessionStorage.clear()
	db.ledger = []
	db.ledger_fails = false
	Object.assign(backend, { checkout_status: 200, went_to: [], bodies: [] })
	vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
		if (url.endsWith('/billing/plans')) {
			return Response.json({ ai_packs: [{ credits: 5000, amount: 500, currency: 'usd' }], ai_custom: null, ai_starter: STARTER })
		}
		backend.bodies.push(JSON.parse(String(init?.body)))
		return Response.json({ url: 'https://polar.test/checkout' }, { status: backend.checkout_status })
	})
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

describe('the starter pack', () => {
	test('is offered to an account that never bought credits, and to no other', async () => {
		const { load_ai_wallet, starter_offer } = await import('./aiWallet')
		expect(starter_offer.value).toBeNull()
		await load_ai_wallet()
		expect(starter_offer.value).toEqual(STARTER)

		db.ledger = [{ id: 1, kind: 'pack_grant', pack_delta: 5000 }]
		await load_ai_wallet()
		expect(starter_offer.value).toBeNull()

		// a refunded purchase is still a purchase
		db.ledger.push({ id: 2, kind: 'pack_refund', pack_delta: -5000 })
		await load_ai_wallet()
		expect(starter_offer.value).toBeNull()
	})

	test('is not offered while it is unknown what was bought', async () => {
		db.ledger_fails = true
		const { ai_wallet, load_ai_wallet, starter_offer } = await import('./aiWallet')
		await load_ai_wallet()
		expect(ai_wallet.wallet).not.toBeNull()
		expect(starter_offer.value).toBeNull()
	})

	test('refused by the backend: says why, and the card goes away', async () => {
		const { ai_wallet, buy_ai_pack, load_ai_wallet, starter_offer } = await import('./aiWallet')
		await load_ai_wallet()
		backend.checkout_status = 409
		db.ledger = [{ id: 1, kind: 'pack_grant', pack_delta: 1500 }]
		await buy_ai_pack('starter')
		await vi.advanceTimersByTimeAsync(0)
		expect(backend.bodies).toEqual([expect.objectContaining({ kind: 'ai_pack', pack: 'starter' })])
		expect(backend.went_to).toEqual([])
		expect(ai_wallet.starter_used).toBe(true)
		expect(ai_wallet.buy_failed).toBe(false)
		expect(starter_offer.value).toBeNull()
	})
})

describe('back from Polar', () => {
	/** Buys in one page and comes back in the next, as the web app does */
	async function leave_and_return(paid: boolean) {
		const before = await import('./aiWallet')
		await before.load_ai_wallet()
		await before.buy_ai_pack('starter')
		expect(backend.went_to).toEqual(['https://polar.test/checkout'])
		vi.resetModules()
		const after = await import('./aiWallet')
		after.resume_ai_purchase(paid)
		return after
	}

	test('waits for the credits and says how many landed', async () => {
		db.ledger = [{ id: 7, kind: 'pack_grant', pack_delta: 5000 }]
		const { ai_wallet, refresh_ai_wallet } = await leave_and_return(true)
		expect(ai_wallet.awaiting).toBe(true)
		await refresh_ai_wallet()
		// the older purchase is not the one being waited for
		expect(ai_wallet.just_bought).toBeNull()
		expect(ai_wallet.wallet?.pack_credits).toBe(5000)

		db.ledger.push({ id: 8, kind: 'pack_grant', pack_delta: 1500 })
		await vi.advanceTimersByTimeAsync(2000)
		expect(ai_wallet.just_bought).toBe(1500)
		expect(ai_wallet.awaiting).toBe(false)
		expect(ai_wallet.wallet?.pack_credits).toBe(6500)
	})

	test('the webhook was faster than the person: the credits are said at once', async () => {
		const after = await leave_and_return(true)
		db.ledger = [{ id: 1, kind: 'pack_grant', pack_delta: 1500 }]
		await after.refresh_ai_wallet()
		expect(after.ai_wallet.just_bought).toBe(1500)
	})

	test('a checkout left unpaid waits for nothing', async () => {
		const { ai_wallet, refresh_ai_wallet, starter_offer } = await leave_and_return(false)
		await refresh_ai_wallet()
		expect(ai_wallet.awaiting).toBe(false)
		expect(ai_wallet.just_bought).toBeNull()
		expect(starter_offer.value).toEqual(STARTER)
	})

	test('a payment that never lands stops being read, and is looked for again when the window is back', async () => {
		const { ai_wallet, refresh_ai_wallet, starter_offer } = await leave_and_return(true)
		await refresh_ai_wallet()
		await vi.advanceTimersByTimeAsync(60_000)
		expect(ai_wallet.awaiting).toBe(true)
		// paid already: not to be paid for twice
		expect(starter_offer.value).toBeNull()
		expect(vi.getTimerCount()).toBe(0)
		db.ledger = [{ id: 1, kind: 'pack_grant', pack_delta: 1500 }]
		await refresh_ai_wallet()
		expect(ai_wallet.just_bought).toBe(1500)
	})
})
