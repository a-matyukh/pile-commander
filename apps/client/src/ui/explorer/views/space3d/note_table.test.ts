import { describe, expect, test } from 'vitest'
import { cell_lines, column_widths, layout_table, line_width, type Piece } from './note_table'

/** Words and spaces of a cell, 10 px a letter */
const cell = (text: string): Piece[] => text.split(/(\s+)/).filter(Boolean).map(piece => ({ text: piece, width: piece.length * 10 }))
const texts = (lines: Piece[][]) => lines.map(line => line.map(piece => piece.text).join(''))

describe("a cell's lines", () => {
	test('break between words, never inside one', () => {
		expect(texts(cell_lines(cell('keep a spare supplier'), 110))).toEqual(['keep a', 'spare', 'supplier'])
		expect(texts(cell_lines(cell('keep a spare supplier'), 0))).toEqual(['keep', 'a', 'spare', 'supplier'])
		expect(texts(cell_lines(cell('keep a spare supplier'), Infinity))).toEqual(['keep a spare supplier'])
	})

	test('a word in several styles stays whole', () => {
		const pieces = [...cell('see bold'), { text: '-ish', width: 40 }]
		expect(texts(cell_lines(pieces, 90))).toEqual(['see', 'bold-ish'])
	})

	test('a <br> starts a line; an empty cell has one', () => {
		expect(texts(cell_lines(cell('one\ntwo'), Infinity))).toEqual(['one', 'two'])
		expect(texts(cell_lines(cell('one \n\n two'), Infinity))).toEqual(['one', '', 'two'])
		expect(texts(cell_lines(cell('last\n'), Infinity))).toEqual(['last'])
		expect(cell_lines([], 100)).toEqual([[]])
	})

	test('a line has no space at its ends: a right-aligned one ends at the edge', () => {
		const lines = cell_lines(cell(' 320  and '), 60)
		expect(texts(lines)).toEqual(['320', 'and'])
		expect(lines.map(line_width)).toEqual([30, 30])
	})
})

describe("a table's columns", () => {
	const total = (widths: number[]) => widths.reduce((a, b) => a + b, 0)

	test('with room to spare they share it by the length of their texts', () => {
		expect(column_widths([20, 20], [30, 60], 180)).toEqual([60, 120])
	})

	test('where lines must break each has its words, and more the more it would take', () => {
		const widths = column_widths([40, 40], [40, 240], 180)
		expect(widths).toEqual([40, 140])
		expect(total(column_widths([30, 50, 20], [90, 300, 70], 200))).toBeCloseTo(200)
	})

	test('they are never narrower than a word: the table is wider then', () => {
		expect(column_widths([80, 90], [100, 200], 120)).toEqual([80, 90])
	})

	test('columns with no text at all share the room alike', () => {
		expect(column_widths([0, 0], [0, 0], 100)).toEqual([50, 50])
	})
})

describe('a table on its card', () => {
	const table = (rows: string[][]) => rows.map(row => row.map(cell))

	test('is as wide as the card; texts keep a gap, the outer ones stand at the edges', () => {
		const laid = layout_table(table([['', 'Sum'], ['Car rental', '320']]), 300, 12)
		expect(laid.width).toBeCloseTo(300)
		const [name, sum] = laid.columns
		expect(name.x).toBe(0)
		expect(sum.x + sum.width).toBeCloseTo(300)
		expect(sum.x - (name.x + name.width)).toBeCloseTo(24)
		expect(laid.rows.map(row => row.map(texts))).toEqual([[[''], ['Sum']], [['Car rental'], ['320']]])
	})

	test('texts that fit in one line are in one, down to the last pixel', () => {
		const rows = table([['ab cd', 'ef gh', 'ij kl'], ['1', '2', '3']])
		// three times 50 px of text, two gaps of two sides
		const laid = layout_table(rows, 150 + 4 * 7, 7)
		expect(laid.rows[0].map(texts)).toEqual([['ab cd'], ['ef gh'], ['ij kl']])
	})

	test('in a narrow card long texts break, and nothing is wider than it', () => {
		const laid = layout_table(table([['Risk', 'What we do', 'Owner'], ['Delivery is late', 'Order two weeks early and keep a spare supplier', 'Anna']]), 320, 12)
		expect(laid.width).toBeCloseTo(320)
		expect(laid.rows[1][1].length).toBeGreaterThan(1)
		laid.rows.forEach(row => row.forEach((lines, c) => lines.forEach(line => expect(line_width(line)).toBeLessThanOrEqual(laid.columns[c].width + 0.02))))
		const last = laid.columns[2]
		expect(last.x + last.width).toBeCloseTo(320)
	})

	test('says how wide it is when its words do not fit', () => {
		expect(layout_table(table([['https://www.pile-commander.app', 'ok']]), 200, 10).width).toBe(300 + 10 + 10 + 20)
	})
})
