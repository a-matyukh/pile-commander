import { describe, expect, test } from 'vitest'
import { COLORS, paint_note } from './paint'
import { note_lines } from './scene_items'

type Drawn = { text: string; x: number; y: number; w: number; size: number; weight: number }

/** A note's card drawn on a canvas that only writes down what it is asked to: a letter is half the type's size, and `tracking` more */
function draw(markdown: string, W: number, H: number, { s = 1, tracking = 0, paper = '#FEF3C7' } = {}) {
	const words: Drawn[] = []
	const rects: { x: number; y: number; w: number; h: number; color: string }[] = []
	const clips: { x: number; y: number; w: number; h: number }[] = []
	let path = { x: 0, y: 0, w: 0, h: 0 }
	const type = () => {
		const [, weight, size] = /(\d+) ([\d.]+)px/.exec(ctx.font)!
		return { weight: Number(weight), size: Number(size) }
	}
	const width = (text: string) => text.length * (type().size / 2 + tracking)
	const ctx = {
		font: '',
		fillStyle: '',
		textBaseline: '',
		save: () => {},
		restore: () => {},
		beginPath: () => {},
		rect: (x: number, y: number, w: number, h: number) => { path = { x, y, w, h } },
		clip: () => clips.push(path),
		measureText: (text: string) => ({ width: width(text) }),
		fillRect: (x: number, y: number, w: number, h: number) => rects.push({ x, y, w, h, color: ctx.fillStyle }),
		fillText: (text: string, x: number, y: number) => words.push({ text, x, y, w: width(text), ...type() }),
	}
	paint_note({ lines: note_lines(markdown), paper, font: 'sans-serif' })(ctx as unknown as CanvasRenderingContext2D, W * s, H * s, s)
	const at = (text: string) => words.find(word => word.text === text)!
	return { words, texts: words.map(word => word.text).filter(text => text.trim()), at, clips, rects, lines: rects.filter(rect => rect.color === COLORS.table_line) }
}

const BUDGET = '**Budget**\n\n| | € |\n|---|---:|\n| Car rental | 320 |\n| Fuel | 1140 |\n| **Total** | **1460** |'
const PAD = 8
const right = (word: Drawn) => word.x + word.w

describe("a note's table on its card", () => {
	test('reads as a table: no pipes and dashes, names in one column, numbers in another', () => {
		const { texts, at } = draw(BUDGET, 280, 280)
		expect(texts).toEqual(['Budget', '€', 'Car', 'rental', '320', 'Fuel', '1140', 'Total', '1460'])
		for (const name of ['Car', 'Fuel', 'Total']) expect(at(name).x).toBe(PAD)
		// `---:` a column's texts end at its edge, the last one's at the card's
		for (const sum of ['€', '320', '1140', '1460']) expect(right(at(sum))).toBeCloseTo(280 - PAD)
		// a row is one line
		expect(at('Car').y).toBe(at('320').y)
		expect(at('Fuel').y).toBeGreaterThan(at('Car').y)
	})

	test('its header is semibold, its type smaller than the note\'s; what is bold in it stays so', () => {
		const { at } = draw(BUDGET, 280, 280)
		expect(at('€')).toMatchObject({ weight: 600, size: 12 })
		expect(at('320')).toMatchObject({ weight: 400, size: 12 })
		expect(at('1460')).toMatchObject({ weight: 700, size: 12 })
		expect(at('Budget').size).toBe(14)
	})

	test('a column is aligned left, in the middle or right', () => {
		const { at } = draw('| left | middle | right |\n|:--|:-:|--:|\n| x | y | z |', 400, 200)
		const middle = (word: Drawn) => word.x + word.w / 2
		expect(at('x').x).toBe(at('left').x)
		expect(middle(at('y'))).toBeCloseTo(middle(at('middle')))
		expect(right(at('z'))).toBeCloseTo(right(at('right')))
	})

	test('a line under each row but the last, as wide as the text', () => {
		const { lines, at } = draw(BUDGET, 280, 280)
		expect(lines).toHaveLength(3)
		for (const line of lines) expect(line).toMatchObject({ x: PAD, w: 280 - 2 * PAD, h: 1 })
		expect(lines[0].y).toBeGreaterThan(at('€').y + 12)
		expect(lines[0].y).toBeLessThan(at('320').y)
	})

	test('on a clear note the lines are see-through: around them it is black, which a light one would take on', () => {
		const { rects, lines } = draw(BUDGET, 280, 280, { paper: 'transparent' })
		expect(lines).toEqual([])
		expect(rects.filter(rect => rect.color === COLORS.border)).toHaveLength(3)
	})

	test('a row that does not fit is left out, and so is all that follows', () => {
		const rows = Array.from({ length: 30 }, (_, i) => `| row${i} | ${i} |`).join('\n')
		const { words, texts, lines } = draw(`Title\n\n| name | n |\n|---|---:|\n${rows}\n\nafter`, 240, 200)
		expect(texts.slice(0, 5)).toEqual(['Title', 'name', 'n', 'row0', '0'])
		expect(texts).not.toContain('after')
		expect(texts).not.toContain('row29')
		for (const word of words) expect(word.y + word.size).toBeLessThanOrEqual(200 - PAD + 1)
		for (const line of lines) expect(line.y + line.h).toBeLessThanOrEqual(200)
	})

	test('a line of text that would fit where a row does not is not drawn there', () => {
		// 22 px are left under the first row: enough for a line, not for a row
		expect(draw('| a |\n|---|\n| 1 |\n| 2 |\n\nafter', 200, 97).texts).toEqual(['a', '1'])
		expect(draw('| a |\n|---|\n| 1 |\n\nafter', 200, 107).texts).toEqual(['a', '1', 'after'])
	})

	test('a row higher than the card shows the lines that fit', () => {
		const { texts, words } = draw('| a | b |\n|---|---|\n| one<br>two<br>three<br>four<br>five<br>six<br>seven | x |\n| no | no |', 200, 120)
		expect(texts).toEqual(['a', 'b', 'one', 'two', 'three', 'x'])
		for (const word of words) expect(word.y + word.size).toBeLessThanOrEqual(120 - PAD + 1)
	})

	test('what is under it follows; a text above it is drawn as ever', () => {
		const { at, texts } = draw('Above\n| a |\n|---|\n| 1 |\n\nUnder', 240, 240)
		expect(texts).toEqual(['Above', 'a', '1', 'Under'])
		expect(at('Above')).toMatchObject({ x: PAD, size: 14 })
		expect(at('Under').x).toBe(PAD)
		expect(at('Under').y).toBeGreaterThan(at('1').y + 12)
	})

	test('texts too long for one line break between words and stay in their column', () => {
		const { words, at, clips } = draw('| Risk | What we do |\n|---|---|\n| Delivery is late | Order two weeks early and keep a spare supplier |', 260, 300)
		expect(at('supplier').y).toBeGreaterThan(at('Order').y)
		expect(at('late').y).toBeGreaterThan(at('Delivery').y)
		const second = words.filter(word => word.x >= at('What').x)
		expect(Math.min(...second.map(word => word.x))).toBe(at('Order').x)
		for (const word of words) {
			expect(word.x).toBeGreaterThanOrEqual(PAD)
			expect(right(word)).toBeLessThanOrEqual((second.includes(word) ? 260 - PAD : at('What').x) + 0.01)
		}
		expect(clips).toEqual([])
	})

	test('a multi-line header stands on the line under it', () => {
		const { at } = draw('| A header of many words that breaks | N |\n|---|---:|\n| x | 1 |', 180, 200)
		expect(at('N').y).toBe(at('breaks').y)
		expect(at('A').y).toBeLessThan(at('N').y)
	})

	test('one too wide for its card gets smaller type and shows all its columns', () => {
		const { words, clips, at } = draw('| Task | Mon | Tue | Wed | Thu |\n|---|---:|---:|---:|---:|\n| Design | 1 | 2 | 3 | 4 |', 200, 160)
		expect(at('Mon').size).toBeLessThan(12)
		expect(at('Mon').size).toBeGreaterThan(8)
		for (const word of words) expect(right(word)).toBeLessThanOrEqual(200 - PAD + 0.5)
		expect(right(at('4'))).toBeCloseTo(200 - PAD, 0)
		expect(clips).toEqual([])
	})

	test('its type is as small as it takes, though letters do not shrink in proportion', () => {
		const { words, at } = draw('| Task | Mon | Tue | Wed | Thu |\n|---|---:|---:|---:|---:|\n| Design | 1 | 2 | 3 | 4 |', 220, 160, { tracking: 1 })
		expect(at('Mon').size).toBeGreaterThan(8)
		for (const word of words) expect(right(word)).toBeLessThanOrEqual(220 - PAD + 0.5)
	})

	test('one far too wide stays readable and is cut at the edge of the text', () => {
		const names = Array.from({ length: 12 }, (_, i) => `Column${i}`).join(' | ')
		const { at, clips, lines } = draw(`| ${names} |\n|${'---|'.repeat(12)}\n| ${names} |`, 200, 160)
		expect(at('Column0').size).toBe(8)
		expect(clips).toHaveLength(1)
		expect(clips[0].x + clips[0].w).toBe(200 - PAD)
		for (const line of lines) expect(line.x + line.w).toBe(200 - PAD)
	})

	test('a face drawn sharper is the same card, larger', () => {
		const one = draw(BUDGET, 280, 280)
		const three = draw(BUDGET, 280, 280, { s: 3 })
		expect(three.words.map(({ text, x, y, size }) => [text, x / 3, y / 3, size / 3].map(v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))))
			.toEqual(one.words.map(({ text, x, y, size }) => [text, x, y, size].map(v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))))
		expect(three.lines[0]).toMatchObject({ x: PAD * 3, w: (280 - 2 * PAD) * 3, h: 3 })
	})
})
