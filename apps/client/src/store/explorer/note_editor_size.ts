import { ref } from 'vue'

/**
 * How large the note editor opens (NoteEditorPanel.vue): a window over the
 * folder, the whole folder area, or the whole window. Remembered. The path
 * reads it too: over the folder the folder stays the place, so the path
 * ends in the folder; larger, the file takes the place and ends the path
 */
export type NoteEditorSize = 'float' | 'folder' | 'window'

const SIZE_KEY = 'pc.note_editor.size'

function read_size(): NoteEditorSize {
	try {
		const saved = localStorage.getItem(SIZE_KEY)
		if (saved === 'float' || saved === 'folder' || saved === 'window') return saved
	} catch {
		// No storage: the default
	}
	return 'float'
}

export const note_editor_size = ref<NoteEditorSize>(read_size())

export function set_note_editor_size(next: NoteEditorSize) {
	note_editor_size.value = next
	try {
		localStorage.setItem(SIZE_KEY, next)
	} catch {
		// Not remembered this time
	}
}
