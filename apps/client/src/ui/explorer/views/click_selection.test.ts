import { describe, expect, it } from 'vitest'
import { click_keys, click_selection } from './click_selection'

const ids = ['a', 'b', 'c', 'd', 'e']
const plain = { toggle: false, range: false }
const cmd = { toggle: true, range: false }
const shift = { toggle: false, range: true }
const cmd_shift = { toggle: true, range: true }

describe('click_selection', () => {
	it('selects one item on a plain click and clears it on a second', () => {
		expect(click_selection(ids, [], null, 'b', plain)).toEqual({ selection: ['b'], anchor: 'b' })
		expect(click_selection(ids, ['b'], 'b', 'b', plain)).toEqual({ selection: [], anchor: null })
		expect(click_selection(ids, ['a', 'b'], 'a', 'b', plain)).toEqual({ selection: ['b'], anchor: 'b' })
	})

	it('adds and takes out with ⌘', () => {
		expect(click_selection(ids, ['a'], 'a', 'c', cmd)).toEqual({ selection: ['a', 'c'], anchor: 'c' })
		expect(click_selection(ids, ['a', 'c'], 'c', 'a', cmd)).toEqual({ selection: ['c'], anchor: 'a' })
	})

	it('selects a range from the anchor with Shift, in the shown order', () => {
		expect(click_selection(ids, ['b'], 'b', 'd', shift)).toEqual({ selection: ['b', 'c', 'd'], anchor: 'b' })
		// The anchor stays: a second Shift click moves the range's other end
		expect(click_selection(ids, ['b', 'c', 'd'], 'b', 'a', shift)).toEqual({ selection: ['b', 'a'], anchor: 'b' })
	})

	it('adds the range to the selection with ⌘⇧', () => {
		expect(click_selection(ids, ['a'], 'c', 'e', cmd_shift)).toEqual({ selection: ['a', 'c', 'd', 'e'], anchor: 'c' })
	})

	it('starts a Shift range at the last selected item when there is no anchor', () => {
		expect(click_selection(ids, ['d'], null, 'b', shift)).toEqual({ selection: ['d', 'c', 'b'], anchor: 'd' })
		expect(click_selection(ids, [], null, 'c', shift)).toEqual({ selection: ['c'], anchor: 'c' })
		// An anchor that left the folder counts as none
		expect(click_selection(ids, ['a'], 'gone', 'b', shift)).toEqual({ selection: ['a', 'b'], anchor: 'a' })
	})

	it('reads ⌘ or Ctrl as toggle and Shift as range', () => {
		expect(click_keys({ metaKey: true, ctrlKey: false, shiftKey: false })).toEqual(cmd)
		expect(click_keys({ metaKey: false, ctrlKey: true, shiftKey: true })).toEqual(cmd_shift)
	})
})
