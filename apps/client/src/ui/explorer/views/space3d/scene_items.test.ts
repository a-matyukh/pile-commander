import { describe, expect, test } from 'vitest'
import type { FolderContainerWidgetChild } from '@/domain/Widget'
import { board_position, DEFAULT_SIZE, IMAGE_DEFAULT_SIZE, NOTE_DEFAULT_SIZE } from '@/services/board/layout'
import { note_lines, note_runs, orbit_theta, plain_line, to_scene_items, with_theta, type ItemLook } from './scene_items'
import type { NoteLine } from './types'

type FileChild = Extract<FolderContainerWidgetChild, { type: 'file' }>

const file = (name: string, extra: Partial<FileChild> = {}): FolderContainerWidgetChild =>
	({ id: `/ws/${name}`, name, type: 'file', ...extra }) as FolderContainerWidgetChild

const folder = (name: string): FolderContainerWidgetChild =>
	({ id: `/ws/${name}`, name, type: 'folder_cover' }) as FolderContainerWidgetChild

const look = (extra: Partial<ItemLook> = {}) => (): ItemLook => ({ glyph: { icon: 'tabler:file' }, url: null, note: null, ...extra })

describe('what the 3D scene draws for a folder', () => {
	test('an item stands where the board puts it, at the board size', () => {
		const placed = file('a.pdf', { position: { x: 300, y: -40 }, size: { width: 150, height: 90 } })
		const loose = file('b.pdf')
		const [a, b] = to_scene_items([placed, loose], look())
		expect(a).toMatchObject({ key: placed.id, x: 300, y: -40, w: 150, h: 90, z: null })
		expect({ x: b.x, y: b.y }).toEqual(board_position(loose, 1))
		expect({ w: b.w, h: b.h }).toEqual({ w: DEFAULT_SIZE.width, h: DEFAULT_SIZE.height })
	})

	test('a height set in 3D is the scene\'s; without one the scene picks the default', () => {
		const [lifted, plain, odd] = to_scene_items(
			[file('a.pdf', { z: 120 }), file('b.pdf'), file('c.pdf', { z: Number.NaN })],
			look(),
		)
		expect(lifted.z).toBe(120)
		expect(plain.z).toBeNull()
		expect(odd.z).toBeNull()
	})

	test('a folder takes its icon and color from the Explorer', () => {
		const [item] = to_scene_items([folder('Trips')], look({ glyph: { icon: 'tabler:plane', color: '#D85A30' } }))
		expect(item).toMatchObject({ kind: 'folder', icon: 'tabler:plane', tint: '#D85A30', label: 'Trips' })
		const [plain] = to_scene_items([folder('Docs')], look({ glyph: { icon: 'tabler:folder' } }))
		expect(plain.tint).toBeNull()
	})

	test("a folder's cover color fills it, as on the board; a picture cover does not", () => {
		const [colored] = to_scene_items([folder('Trips')], look({ glyph: { icon: 'tabler:template', color: '#534AB7' }, cover: '#C4D9F7' }))
		expect(colored).toMatchObject({ kind: 'folder', fill: '#C4D9F7', tint: '#534AB7' })
		const [pictured] = to_scene_items([folder('Cats')], look({ cover: 'blob:cats' }))
		expect(pictured.fill).toBeNull()
		const [none] = to_scene_items([folder('Docs')], look({ cover: 'none' }))
		expect(none.fill).toBeNull()
		const [rgb] = to_scene_items([folder('Old')], look({ cover: 'rgb(196, 217, 247)' }))
		expect(rgb.fill).toBe('rgb(196, 217, 247)')
		const [odd] = to_scene_items([folder('Odd')], look({ cover: 'pile:cover-bad' }))
		expect(odd.fill).toBeNull()
	})

	test('a note shown on the board is a card with its text as the board shows it, on its own color', () => {
		const note = file('Plan.md', { is_preview: true, background: '#FFF1B8' })
		const [item] = to_scene_items([note], look({ note: '# Plan for the week\n- buy a lamp\n- call **Anna**' }))
		expect(item).toMatchObject({ kind: 'note', paper: '#FFF1B8' })
		expect(item.lines?.map(({ text, level }) => ({ text, level }))).toEqual([
			{ text: 'Plan for the week', level: 1 },
			{ text: '• buy a lamp', level: 0 },
			{ text: '• call Anna', level: 0 },
		])
		expect({ w: item.w, h: item.h }).toEqual({ w: NOTE_DEFAULT_SIZE.width, h: NOTE_DEFAULT_SIZE.height })
	})

	test('a note without a color, or with a picture behind it, is white', () => {
		const plain = file('a.md', { is_preview: true })
		const pictured = file('b.md', { is_preview: true, background: 'blob:abc' })
		const kept = file('c.md', { is_preview: true, background: 'pile:background-0a1b2c3d.webp' })
		const [a, b, c] = to_scene_items([plain, pictured, kept], look())
		expect(a.paper).toBe('#FFFFFF')
		expect(b.paper).toBe('#FFFFFF')
		expect(c.paper).toBe('#FFFFFF')
	})

	test('a clear color stays clear: the scene draws such a note as its text alone', () => {
		const [title] = to_scene_items([file('Title.md', { is_preview: true, background: 'transparent' })], look({ note: '# Harbor' }))
		expect(title).toMatchObject({ kind: 'note', paper: 'transparent' })
	})

	test('a .md the board shows as a file is a file card here too', () => {
		const [item] = to_scene_items([file('Readme.md')], look())
		expect(item).toMatchObject({ kind: 'file', label: 'Readme.md' })
	})

	test('a picture shows itself unless it was turned into a file', () => {
		const [shown, hidden] = to_scene_items([file('sea.jpg'), file('cat.png', { is_preview: false })], look({ url: 'blob:sea' }))
		expect(shown).toMatchObject({ kind: 'image', url: 'blob:sea' })
		expect({ w: shown.w, h: shown.h }).toEqual({ w: IMAGE_DEFAULT_SIZE.width, h: IMAGE_DEFAULT_SIZE.height })
		expect(shown.tone).toMatch(/^#[0-9A-F]{6}$/i)
		expect(hidden).toMatchObject({ kind: 'file', label: 'cat.png' })
		expect(shown.gif).toBe(false)
		const [gif] = to_scene_items([file('Celebration.GIF')], look({ url: 'blob:party' }))
		expect(gif).toMatchObject({ kind: 'image', gif: true })
	})

	test('a picture whose content could not be had keeps its placeholder', () => {
		const [item] = to_scene_items([file('sea.jpg')], look({ url: false }))
		expect(item).toMatchObject({ kind: 'image', url: null })
	})

	test('a 3D model is always a model, in its card size, and says so when it cannot be had', () => {
		const [loading, ready, failed] = to_scene_items(
			[file('chair.glb'), file('duck.gltf', { is_preview: true }), file('bird.glb')],
			child => ({ glyph: { icon: 'tabler:file' }, url: child.name === 'duck.gltf' ? 'blob:duck' : child.name === 'bird.glb' ? false : null, note: null }),
		)
		expect(loading).toMatchObject({ kind: 'model', url: null, failed: false, w: DEFAULT_SIZE.width })
		expect(ready).toMatchObject({ kind: 'model', url: 'blob:duck', failed: false })
		expect(failed).toMatchObject({ kind: 'model', url: null, failed: true })
	})

	test('any other file is a card with its icon and name', () => {
		const [item] = to_scene_items([file('Budget.pdf')], look({ glyph: { icon: 'tabler:file-type-pdf', color: '#1D9E75' } }))
		expect(item).toMatchObject({ kind: 'file', icon: 'tabler:file-type-pdf', tint: '#1D9E75', label: 'Budget.pdf' })
	})

	test("a system folder's card shows its own name, as the Explorer does", () => {
		const [item] = to_scene_items([folder('Downloads')], look({ name: 'Загрузки' }))
		expect(item.label).toBe('Загрузки')
	})
})

describe('a note card read from markdown', () => {
	test('lines stay lines: a heading larger, list marks kept, an empty line a gap', () => {
		expect(note_lines('## Trip\nTbilisi, Kazbegi\n\n\nBatumi\n1. pack\n- [x] tickets\n- [ ] hotel\n> quiet').map(({ text, level, gap }) => (gap ? { text, level, gap } : { text, level }))).toEqual([
			{ text: 'Trip', level: 2 },
			{ text: 'Tbilisi, Kazbegi', level: 0 },
			{ text: '', level: 0, gap: true },
			{ text: 'Batumi', level: 0 },
			{ text: '1. pack', level: 0 },
			{ text: '☑ tickets', level: 0 },
			{ text: '☐ hotel', level: 0 },
			{ text: 'quiet', level: 0 },
		])
	})

	test('colors and highlights the editor writes as HTML are drawn, not shown as tags', () => {
		const runs = note_runs('<span style="color: #3b7a1e"><mark style="background-color: #d9e9fb">dsafsdf</mark></span> rest &amp; more')
		expect(runs).toEqual([
			{ text: 'dsafsdf', color: '#3b7a1e', mark: '#d9e9fb' },
			{ text: ' rest & more' },
		])
		expect(note_lines('<span style="color: red">a</span>')[0].text).toBe('a')
	})

	test('markdown emphasis is drawn in its style; snake_case stays as written', () => {
		expect(note_runs('**bold** and *it* and ~~old~~ and `code` in snake_case_name')).toEqual([
			{ text: 'bold', bold: true },
			{ text: ' and ' },
			{ text: 'it', italic: true },
			{ text: ' and ' },
			{ text: 'old', strike: true },
			{ text: ' and ' },
			{ text: 'code', code: true },
			{ text: ' in snake_case_name' },
		])
	})

	test('an empty or unread note is an empty card: no title made from its name', () => {
		expect(note_lines(null)).toEqual([])
		expect(note_lines('\n  \n')).toEqual([])
	})

	test('markdown marks go, links and pictures keep their text', () => {
		expect(plain_line('> quote')).toBe('quote')
		expect(plain_line('- [x] done')).toBe('done')
		expect(plain_line('1. first')).toBe('first')
		expect(plain_line('see [the plan](https://x.y) and ![cover](c.png)')).toBe('see the plan and cover')
		expect(plain_line('**bold** _it_ ~~old~~ `code`')).toBe('bold it old code')
	})
})

describe("a note's table, as the board shows it", () => {
	/** A table's cells as plain text */
	const cells = (line: NoteLine | undefined) => line?.table?.rows.map(row => row.map(cell => cell.map(run => run.text).join('')))
	/** A note's lines: the text of each, a table's cells */
	const read = (text: string) => note_lines(text).map(line => cells(line) ?? (line.gap ? null : line.text))

	test('it is one line of the card: its header, its rows, the alignment of its columns; the dashes are gone', () => {
		const lines = note_lines('**Budget**\n\n| | € |\n|---|---:|\n| Car rental | 320 |\n| **Total** | **1380** |')
		expect(lines).toEqual([
			{ text: 'Budget', level: 0, runs: [{ text: 'Budget', bold: true }] },
			{ text: '', level: 0, gap: true },
			{
				text: '',
				level: 0,
				table: {
					align: [null, 'right'],
					rows: [
						[[], [{ text: '€' }]],
						[[{ text: 'Car rental' }], [{ text: '320' }]],
						[[{ text: 'Total', bold: true }], [{ text: '1380', bold: true }]],
					],
				},
			},
		])
	})

	test('a column is aligned as its dashes say; a table needs no pipes at its edges', () => {
		const [line] = note_lines('a | b | c | d\n:-- | :-: | --: | ---\n1 | 2 | 3 | 4')
		expect(line.table?.align).toEqual(['left', 'center', 'right', null])
		expect(cells(line)).toEqual([['a', 'b', 'c', 'd'], ['1', '2', '3', '4']])
	})

	test('a row has as many cells as the header: what is missing is empty, what is over is gone', () => {
		expect(read('| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 3 |\nno pipes')).toEqual([
			[['a', 'b'], ['1', ''], ['1', '2'], ['no pipes', '']],
		])
	})

	test('a pipe in code or after a backslash is text; a <br> breaks the line; styles are drawn', () => {
		const [line] = note_lines('| Type | Note |\n|---|---|\n| `string | null` | 1 \\| 2 |\n| ``a ` | b`` | one<br>two<br/>three |\n| <span style="color: #3b7a1e">green</span> | see [the plan](https://x.y) |')
		expect(cells(line)).toEqual([['Type', 'Note'], ['string | null', '1 | 2'], ['a  | b', 'one\ntwo\nthree'], ['green', 'see the plan']])
		expect(line.table?.rows[1][0]).toEqual([{ text: 'string | null', code: true }])
		expect(line.table?.rows[3][0]).toEqual([{ text: 'green', color: '#3b7a1e' }])
	})

	test('it starts right under a text and ends at an empty line, a heading, a list or code', () => {
		expect(read('Text\n| a | b |\n|---|---|\n| 1 | 2 |\n# Next\nText\n\n| c |\n|---|\n- item')).toEqual([
			'Text', [['a', 'b'], ['1', '2']], 'Next', 'Text', null, [['c']], '• item',
		])
		expect(read('| a | b |\r\n|---|---|\r\n| 1 | 2 |\r\n\r\nafter\r\n')).toEqual([[['a', 'b'], ['1', '2']], null, 'after'])
		expect(read('| a |\n|---|\n| 1 |\n```\n| b |\n|---|\n```')).toEqual([[['a'], ['1']], '| b |', '|---|'])
		expect(read('| a |\n|---|\n| 1 |\n```\n\ncode\n```')).toEqual([[['a'], ['1']], null, 'code'])
	})

	test('what only looks like one stays as it is written', () => {
		expect(read('a | b\nc | d')).toEqual(['a | b', 'c | d'])
		expect(read('Title\n---\nText')).toEqual(['Title', '---', 'Text'])
		expect(read('| a | b | c |\n|---|---|\n| 1 | 2 | 3 |')).toEqual(['| a | b | c |', '|---|---|', '| 1 | 2 | 3 |'])
		expect(read('- a | b\n|---|---|')).toEqual(['• a | b', '|---|---|'])
	})

	test('in a block of code it is code, and right after the block it is a table again', () => {
		const table = '| a | b |\n|---|---|'
		expect(read('```md\n' + table + '\n```\n' + table)).toEqual(['md', '| a | b |', '|---|---|', [['a', 'b']]])
		// a block is closed by as many of its own marks, with nothing after them
		expect(read('~~~~\n```\n~~~\n~~~~ x\n' + table + '\n~~~~\n\n' + table).slice(-2)).toEqual([null, [['a', 'b']]])
		// three backticks around a word in a line open none
		expect(read('```x``` text\n' + table)[1]).toEqual([['a', 'b']])
	})

	test('in a .txt it is not one: the board shows that as it is written', () => {
		const text = '| a | b |\n|---|---|'
		const [md, txt] = to_scene_items([file('a.md', { is_preview: true }), file('a.txt', { is_preview: true })], look({ note: text }))
		expect(md.lines?.map(line => !!line.table)).toEqual([true])
		expect(txt.lines?.map(line => line.text)).toEqual(['| a | b |', '|---|---|'])
	})

	test('a long one is read as far as a card can show it, and nothing under it', () => {
		const rows = Array.from({ length: 100 }, (_, i) => `| ${i} |`).join('\n')
		const lines = note_lines(`Title\n| n |\n|---|\n${rows}\n\nafter`, { max: 10 })
		expect(lines.map(line => line.text)).toEqual(['Title', ''])
		expect(cells(lines[1])).toEqual([['n'], ...Array.from({ length: 9 }, (_, i) => [String(i)])])
		// one that just fits is followed by the rest of the note
		expect(note_lines('| n |\n|---|\n| 1 |\n| 2 |\n\nafter', { max: 3 }).map(line => line.text)).toEqual(['', '', 'after'])
	})
})

describe("a model's turn, shared with the board", () => {
	test("it faces the 3D camera as it faces the board's viewer", () => {
		const turned = file('duck.glb', { model_camera: { orbit: '0.5rad 1.2rad 4m', target: 'auto auto auto', fieldOfView: '30deg' } })
		const [model] = to_scene_items([turned], look({ url: 'blob:duck' }))
		expect(model.yaw).toBeCloseTo(-0.5)
		const [plain] = to_scene_items([file('chair.glb')], look({ url: 'blob:chair' }))
		expect(plain.yaw).toBe(0)
	})

	test('the board keeps radians or degrees; a turn in 3D writes the angle and keeps the rest', () => {
		expect(orbit_theta('30deg 75deg 105%')).toBeCloseTo(Math.PI / 6)
		expect(orbit_theta('-0.25rad 1rad 2m')).toBeCloseTo(-0.25)
		expect(orbit_theta(undefined)).toBeNull()
		expect(with_theta({ orbit: '0.5rad 1.2rad 4m', target: '0m 1m 0m', fieldOfView: '30deg' }, 1)).toEqual({ orbit: '1rad 1.2rad 4m', target: '0m 1m 0m', fieldOfView: '30deg' })
		expect(with_theta(undefined, -0.3)).toEqual({ orbit: '-0.3rad 75deg 105%', target: 'auto auto auto', fieldOfView: 'auto' })
	})
})
