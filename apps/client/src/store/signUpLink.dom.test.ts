// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'

const navigation = vi.hoisted(() => ({ opened: [] as string[], state: null as unknown as { location: object | null } }))

vi.mock('@/store/explorer/navigation', async () => {
	const { reactive } = await import('vue')
	navigation.state = reactive({ location: null as object | null })
	return {
		explorer_navigation: {
			get location() { return navigation.state.location },
			open_page: async (page: string) => { navigation.opened.push(page) },
		},
	}
})

beforeEach(() => {
	vi.resetModules()
	navigation.opened = []
})

async function open_at(address: string) {
	window.history.replaceState(null, '', address)
	return await import('./signUpLink')
}

test('opens the account page once the explorer is up, and hands the address over once', async () => {
	const { take_sign_up_wish } = await open_at('/?sign_up#email=ann%2Bstart%40example.com')
	expect(window.location.search + window.location.hash).toBe('')
	expect(navigation.opened).toEqual([])

	navigation.state.location = { kind: 'folder' }
	await nextTick()
	navigation.state.location = { kind: 'page' }
	await nextTick()
	expect(navigation.opened).toEqual(['account'])

	expect(take_sign_up_wish()).toEqual({ email: 'ann+start@example.com' })
	expect(take_sign_up_wish()).toBeNull()
})

test('an ordinary visit opens nothing and keeps its address', async () => {
	const { take_sign_up_wish } = await open_at('/?utm_source=x#k=v')
	navigation.state.location = { kind: 'folder' }
	await nextTick()
	expect(navigation.opened).toEqual([])
	expect(take_sign_up_wish()).toBeNull()
	expect(window.location.search + window.location.hash).toBe('?utm_source=x#k=v')
})
