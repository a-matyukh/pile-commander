import { nextTick, ref, type Ref } from 'vue'

/**
 * The open folder's name turned into a field and back (FolderName.vue).
 * Enter or a click elsewhere keeps the new name, Escape leaves the old one;
 * an empty or unchanged name renames nothing
 */
export function use_folder_name_edit(options: {
	name: () => string
	can_rename: () => boolean
	rename: (name: string) => void
	field: Ref<HTMLInputElement | null>
}) {
	const editing = ref(false)
	const draft = ref('')

	async function start() {
		if (!options.can_rename() || editing.value) return
		draft.value = options.name()
		editing.value = true
		await nextTick()
		options.field.value?.focus()
		options.field.value?.select()
	}

	function finish(keep: boolean) {
		if (!editing.value) return
		editing.value = false
		const name = draft.value.trim()
		if (keep && name && name !== options.name()) options.rename(name)
	}

	function on_key(event: KeyboardEvent) {
		// The folder's own keys (arrows, Delete, shortcuts) stay out of the field
		event.stopPropagation()
		if (event.key === 'Enter' && !event.isComposing) {
			event.preventDefault()
			finish(true)
		} else if (event.key === 'Escape') {
			event.preventDefault()
			finish(false)
		}
	}

	return { editing, draft, start, finish, on_key }
}
