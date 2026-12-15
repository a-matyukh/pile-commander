import { describe, expect, test } from 'vitest'
import { actions_for, credits_available, ledger_change, parse_access, parse_wallet, plan_credits_now } from './credits'

describe('ai credits', () => {
	const now = Date.parse('2026-12-15T12:00:00Z')

	test('the plan allowance counts only while its month runs; packs always', () => {
		const wallet = { plan_credits: 4500, plan_credits_until: '2027-01-01T00:00:00Z', pack_credits: 5000 }
		expect(plan_credits_now(wallet, now)).toBe(4500)
		expect(credits_available(wallet, now)).toBe(9500)
		const expired = { ...wallet, plan_credits_until: '2026-12-01T00:00:00Z' }
		expect(credits_available(expired, now)).toBe(5000)
		expect(credits_available(null, now)).toBe(0)
	})

	test('credits become actions, rounded down', () => {
		expect(actions_for(4500)).toBe(1125)
		expect(actions_for(3)).toBe(0)
		expect(actions_for(-3)).toBe(0)
	})

	test('a journal row shows what it did to the balance', () => {
		expect(ledger_change({ id: 1, kind: 'spend', plan_delta: -6, pack_delta: -2, credits: 8, created_at: '' })).toBe(-8)
		expect(ledger_change({ id: 2, kind: 'free_use', plan_delta: 0, pack_delta: 0, credits: 8, created_at: '' })).toBe(0)
	})

	test('rows from the database are read defensively', () => {
		expect(parse_wallet({ plan_credits: '4500', plan_credits_until: null, pack_credits: 7 })).toEqual({
			plan_credits: 4500, plan_credits_until: null, pack_credits: 7,
		})
		expect(parse_wallet(null)).toBeNull()
		expect(parse_access('free')).toBe('free')
		expect(parse_access(undefined)).toBe('retail')
	})
})
