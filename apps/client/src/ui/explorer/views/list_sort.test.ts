import { describe, expect, it } from 'vitest'
import { sort_list } from './list_sort'

const file = (name: string) => ({ name, type: 'file' })
const folder = (name: string) => ({ name, type: 'folder' })

describe('sort_list', () => {
	const items = [
		file('report.pdf'),
		file('photo 10.png'),
		folder('Zeta'),
		file('notes.md'),
		file('Makefile'),
		file('clip.mp4'),
		file('photo 2.png'),
		file('cover.jpg'),
		folder('alpha'),
		file('data.json'),
		file('song.mp3'),
	]

	it('keeps the folder order as it comes', () => {
		expect(sort_list(items, 'folder')).toBe(items)
	})

	it('puts folders first, then files, by name with numbers read as numbers', () => {
		expect(sort_list(items, 'name').map(item => item.name)).toEqual([
			'alpha',
			'Zeta',
			'clip.mp4',
			'cover.jpg',
			'data.json',
			'Makefile',
			'notes.md',
			'photo 2.png',
			'photo 10.png',
			'report.pdf',
			'song.mp3',
		])
	})

	it('puts folders first, then files grouped by type, extension and name', () => {
		expect(sort_list(items, 'type').map(item => item.name)).toEqual([
			'alpha',
			'Zeta',
			'notes.md',
			'cover.jpg',
			'photo 2.png',
			'photo 10.png',
			'clip.mp4',
			'song.mp3',
			'data.json',
			'report.pdf',
			'Makefile',
		])
	})
})
