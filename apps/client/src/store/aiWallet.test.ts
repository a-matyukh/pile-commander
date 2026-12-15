import { beforeEach, describe, expect, test, vi } from 'vitest'

const insert = vi.fn(async () => ({ error: null }))
vi.mock('@/services/cloud/client', () => ({
	require_supabase: () => ({
		auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
		from: () => ({ insert }),
	}),
	backend_url: 'http://localhost:3000',
}))

describe('the AI funnel', () => {
	beforeEach(() => {
		insert.mockClear()
		vi.resetModules()
	})

	test('a view counts once per half hour; Top up every time', async () => {
		const { record_ai_step } = await import('./aiWallet')
		record_ai_step('screen_opened', 0)
		record_ai_step('screen_opened', 10 * 60 * 1000)
		record_ai_step('screen_opened', 31 * 60 * 1000)
		record_ai_step('top_up_clicked', 0)
		record_ai_step('top_up_clicked', 1)
		await new Promise(r => setTimeout(r, 0))
		await new Promise(r => setTimeout(r, 0))
		const steps = insert.mock.calls.map(call => (call as unknown[])[0] as { step: string })
		expect(steps.filter(s => s.step === 'screen_opened')).toHaveLength(2)
		expect(steps.filter(s => s.step === 'top_up_clicked')).toHaveLength(2)
		expect(steps[0]).toEqual({ owner_id: 'u1', step: 'screen_opened' })
	})
})
