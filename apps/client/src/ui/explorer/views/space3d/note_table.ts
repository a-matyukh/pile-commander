/**
 * How a note's table lies on its card: as the browser lays out the board's
 * table, which is as wide as the note's text. A column takes the share of
 * the width its longest text asks for; where texts do not fit in one line
 * they break between words, never inside one.
 */

/** A word of a cell, or a space between two, measured; a space with a line break in it (a <br>) ends the line */
export type Piece = { text: string; width: number }

const is_space = (piece: Piece) => /^\s+$/.test(piece.text)

const sum = (widths: readonly number[]) => widths.reduce((a, b) => a + b, 0)

/** How wide a line is drawn */
export const line_width = (line: readonly Piece[]) => line.reduce((width, piece) => width + piece.width, 0)

/** A cell's lines, none wider than `width` unless a word alone is; at least one, an empty cell's is empty */
export function cell_lines<T extends Piece>(pieces: readonly T[], width: number): T[][] {
	const lines: T[][] = [[]]
	let x = 0
	const next = () => {
		lines.push([])
		x = 0
	}
	for (let i = 0; i < pieces.length;) {
		const piece = pieces[i]
		if (is_space(piece)) {
			const breaks = piece.text.split('\n').length - 1
			for (let n = 0; n < breaks; n++) next()
			// a line starts with no space
			if (!breaks && x) {
				lines[lines.length - 1].push(piece)
				x += piece.width
			}
			i++
			continue
		}
		// pieces with no space between them are one word, in several styles
		let end = i
		while (end < pieces.length && !is_space(pieces[end])) end++
		const w = line_width(pieces.slice(i, end))
		if (x && x + w > width) next()
		for (; i < end; i++) lines[lines.length - 1].push(pieces[i])
		x += w
	}
	// and ends with none, so that a right-aligned one ends where its column does
	for (const line of lines) while (line.length && is_space(line[line.length - 1])) line.pop()
	while (lines.length > 1 && !lines[lines.length - 1].length) lines.pop()
	return lines
}

/**
 * The columns' widths in a table `room` wide, as CSS has them: `max` is a
 * column's with no line broken, `min` with every one it can be. Wider than
 * `room` only when even `min` is
 */
export function column_widths(min: readonly number[], max: readonly number[], room: number): number[] {
	const least = sum(min)
	const most = sum(max)
	if (most <= room) return max.map(w => (most ? (w * room) / most : room / max.length))
	if (least >= room) return [...min]
	return min.map((w, c) => w + ((max[c] - w) * (room - least)) / (most - least))
}

/** Where everything in a table is; its rows have a cell for each column */
export type TableLayout<T> = {
	/** Each column's text: where it starts, from the table's left edge, and its width */
	columns: { x: number; width: number }[]
	/** Each row's cells, each its lines */
	rows: T[][][][]
	/** How wide the table is: `room`, or more when its words need more */
	width: number
}

/** A table of measured cells in a card `room` wide; `gap` is on both sides of a line between two columns */
export function layout_table<T extends Piece>(cells: readonly (readonly (readonly T[])[])[], room: number, gap: number): TableLayout<T> {
	const count = cells[0]?.length ?? 0
	const before = (c: number) => (c ? gap : 0)
	const around = (c: number) => before(c) + (c < count - 1 ? gap : 0)
	/** A column's width when its lines break at `width` */
	const widest = (c: number, width: number) =>
		around(c) + cells.reduce((most, row) => cell_lines(row[c], width).reduce((w, line) => Math.max(w, line_width(line)), most), 0)
	const list = Array.from({ length: count }, (_, c) => c)
	const widths = column_widths(list.map(c => widest(c, 0)), list.map(c => widest(c, Infinity)), room)
	let x = 0
	const columns = widths.map((width, c) => {
		const column = { x: x + before(c), width: width - around(c) }
		x += width
		return column
	})
	return {
		columns,
		// a hair of slack: a column exactly as wide as its text must not break it over a rounding
		rows: cells.map(row => row.map((cell, c) => cell_lines(cell, columns[c].width + 0.01))),
		width: x,
	}
}
