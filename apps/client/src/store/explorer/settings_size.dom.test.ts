// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { EXPLORER_SETTINGS_KEY } from './settings'

// The runner's own localStorage is not usable here: one in memory, fresh per test
function memory_storage(): Storage {
	const items = new Map<string, string>()
	return {
		get length() { return items.size },
		clear: () => items.clear(),
		getItem: key => items.get(key) ?? null,
		key: index => [...items.keys()][index] ?? null,
		removeItem: key => { items.delete(key) },
		setItem: (key, value) => { items.set(key, String(value)) },
	}
}

function fresh_storage() {
	const storage = memory_storage()
	vi.stubGlobal('localStorage', storage)
	Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
	vi.resetModules()
}

beforeEach(fresh_storage)

async function load_with(stored: Record<string, unknown> | null, lifted = false) {
	if (stored) localStorage.setItem(EXPLORER_SETTINGS_KEY, JSON.stringify(stored))
	if (lifted) localStorage.setItem('pile_commander_explorer_size_auto', '1')
	const { explorer_settings } = await import('./settings')
	return explorer_settings.size
}

test('a Normal kept from before Automatic existed becomes Automatic, once', async () => {
	expect(await load_with({ size: 'normal' })).toBe('auto')
})

test('Large stays Large; a Normal chosen after the change stays Normal', async () => {
	expect(await load_with({ size: 'large' })).toBe('large')
	fresh_storage()
	expect(await load_with({ size: 'normal' }, true)).toBe('normal')
})

test('nothing stored: Automatic', async () => {
	expect(await load_with(null)).toBe('auto')
})
