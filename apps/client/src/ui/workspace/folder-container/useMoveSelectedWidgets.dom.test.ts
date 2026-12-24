// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, defineComponent, ref, type App } from 'vue'
import type { FolderContainerWidgetChild, Position } from '@/domain/Widget'

// A cloud folder in small: every write waits for the network
const written: Array<{ id: string; position: Position }> = []
const pending: Array<() => void> = []
const ws = {
	can_write: true,
	selection: ['a', 'b'],
	change_position: vi.fn((id: string, position: Position) => {
		written.push({ id, position })
		return new Promise<void>(resolve => pending.push(resolve))
	}),
}
vi.mock('@/ui/workspace/useWorkspace', () => ({ useRequireWorkspace: () => () => ws }))
vi.mock('@/store/history', () => ({
	record_action: (_ws: unknown, _where: unknown, _label: string, fn: (tx: undefined) => Promise<unknown>) => fn(undefined),
}))
vi.mock('@/i18n', () => ({ t: (key: string) => key }))

const { useMoveSelectedWidgets } = await import('./useMoveSelectedWidgets')

let app: App | null = null
afterEach(() => {
	app?.unmount()
	app = null
	document.body.innerHTML = ''
	written.length = 0
	pending.length = 0
})

function mount_board() {
	const children: FolderContainerWidgetChild[] = [
		{ id: 'a', name: 'a.md', type: 'file', position: { x: 10, y: 10 } },
		{ id: 'b', name: 'b.md', type: 'file', position: { x: 50, y: 10 } },
	]
	const View = defineComponent({
		setup() {
			useMoveSelectedWidgets({
				children,
				editingNoteId: ref(null),
				boardSnapSettings: { grid_size: 20 } as never,
			})
			return () => null
		},
	})
	app = createApp(View)
	app.mount(document.createElement('div'))
}

test('an arrow key starts writing every selected widget at once, not one round trip after another', () => {
	mount_board()

	window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))

	// Nothing has answered yet, and both are on their way
	expect(pending).toHaveLength(2)
	expect(written).toEqual([
		{ id: 'a', position: { x: 11, y: 10 } },
		{ id: 'b', position: { x: 51, y: 10 } },
	])
	for (const resolve of pending) resolve()
})

test('an open menu keeps the arrows: they reach it and the selected widgets stay', () => {
	mount_board()
	document.body.innerHTML = '<div role="menu" data-state="open"><div role="menuitem" tabindex="-1"></div></div>'
	const menu = document.querySelector('[role="menu"]')!
	const reached = vi.fn()
	menu.addEventListener('keydown', reached)
	const press = () => {
		const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
		menu.firstElementChild!.dispatchEvent(event)
		return event
	}

	expect(press().defaultPrevented).toBe(false)
	expect(reached).toHaveBeenCalledTimes(1)
	expect(written).toEqual([])

	// A menu that stays mounted while closed does not hold the arrows
	menu.setAttribute('data-state', 'closed')
	expect(press().defaultPrevented).toBe(true)
	expect(written.map(move => move.id)).toEqual(['a', 'b'])
})

test('a text field keeps the arrows', () => {
	mount_board()
	document.body.innerHTML = '<input>'
	document.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
	expect(written).toEqual([])
})
