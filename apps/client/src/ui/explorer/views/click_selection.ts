/** The keys held during a click on an item, as Finder reads them */
export type ClickKeys = { toggle: boolean; range: boolean }

export function click_keys(event: Pick<MouseEvent, 'metaKey' | 'ctrlKey' | 'shiftKey'>): ClickKeys {
	return { toggle: event.metaKey || event.ctrlKey, range: event.shiftKey }
}

/**
 * The selection after a click on an item, as in Finder's list:
 * - ⌘ (Ctrl elsewhere) adds the item or takes it out;
 * - Shift selects every item from the anchor (the last item clicked without
 *   Shift) to this one, in the order they are shown;
 * - a plain click selects the item alone, or clears the selection when it
 *   was the only one selected already.
 * `ids` is the shown order; the anchor it returns is kept for the next click
 */
export function click_selection(
	ids: readonly string[],
	selection: readonly string[],
	anchor: string | null,
	id: string,
	keys: ClickKeys,
): { selection: string[]; anchor: string | null } {
	if (keys.range) {
		const from = anchor !== null && ids.includes(anchor)
			? anchor
			: [...selection].reverse().find(selected => ids.includes(selected)) ?? id
		const start = ids.indexOf(from)
		const end = ids.indexOf(id)
		if (start < 0 || end < 0) return { selection: [id], anchor: id }
		// The clicked item last: the arrows go on from it
		const range = ids.slice(Math.min(start, end), Math.max(start, end) + 1)
		if (end < start) range.reverse()
		// ⌘⇧ adds the range to what was selected; Shift alone replaces it
		const kept = keys.toggle ? selection.filter(selected => !range.includes(selected)) : []
		return { selection: [...kept, ...range], anchor: from }
	}
	if (keys.toggle) {
		const next = selection.includes(id) ? selection.filter(selected => selected !== id) : [...selection, id]
		return { selection: next, anchor: id }
	}
	if (selection.length === 1 && selection[0] === id) return { selection: [], anchor: null }
	return { selection: [id], anchor: id }
}
