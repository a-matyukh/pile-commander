import { describe, expect, test, vi } from 'vitest'
import { reactive } from 'vue'

const navigation = reactive<{ location: unknown; target: unknown }>({ location: null, target: null })
vi.mock('@/store/explorer/navigation', () => ({ explorer_navigation: navigation }))

const { use_folder_place } = await import('./use_folder_place')
const { set_note_editor_size } = await import('@/store/explorer/note_editor_size')
const { explorer_settings } = await import('@/store/explorer/settings')

const ref = { drive_id: 'browser', root_id: '/', folder_id: '/backlog' } as const

describe('the path while a note is open in the editor', () => {
	test('in the window over the folder the path ends in the folder; larger, in the file', () => {
		explorer_settings.path_full = true
		navigation.location = { kind: 'folder', ref, file_id: '/backlog/Note 23.md' }
		const place = use_folder_place()

		set_note_editor_size('float')
		expect(place.title.value).toBe('backlog')
		expect(place.crumbs.value.map(crumb => crumb.name)).not.toContain('backlog')
		expect(place.title_is_file.value).toBe(false)

		for (const size of ['folder', 'window'] as const) {
			set_note_editor_size(size)
			expect(place.title.value).toBe('Note 23.md')
			expect(place.crumbs.value.at(-1)?.name).toBe('backlog')
			expect(place.title_is_file.value).toBe(true)
		}
		set_note_editor_size('float')
	})

	test('no file open: the folder ends the path, whatever the editor size', () => {
		navigation.location = { kind: 'folder', ref }
		const place = use_folder_place()
		set_note_editor_size('window')
		expect(place.title.value).toBe('backlog')
		expect(place.title_is_file.value).toBe(false)
		set_note_editor_size('float')
	})
})
