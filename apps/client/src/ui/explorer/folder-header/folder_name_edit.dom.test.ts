// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { ref } from 'vue'
import { use_folder_name_edit } from './folder_name_edit'

let input: HTMLInputElement | null = null
afterEach(() => {
	input?.remove()
	input = null
})

function setup(can_rename = true) {
	const renamed: string[] = []
	input = document.createElement('input')
	document.body.append(input)
	const field = ref<HTMLInputElement | null>(null)
	const edit = use_folder_name_edit({
		name: () => 'pc backlog',
		can_rename: () => can_rename,
		rename: name => renamed.push(name),
		field,
	})
	// What the template does: the field appears while editing, showing the draft
	const open = async () => {
		field.value = input
		await edit.start()
	}
	const key = (key: string) => {
		const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
		edit.on_key(event)
		return event
	}
	return { edit, renamed, open, key }
}

test('a name that may not be renamed does not open the field', async () => {
	const { edit, open } = setup(false)
	await open()
	expect(edit.editing.value).toBe(false)
})

test('the field opens with the whole name selected; Enter keeps the new name, trimmed', async () => {
	const { edit, renamed, open, key } = setup()
	await open()
	expect(edit.editing.value).toBe(true)
	expect(edit.draft.value).toBe('pc backlog')
	expect(document.activeElement).toBe(input)
	edit.draft.value = '  Backlog  '
	expect(key('Enter').defaultPrevented).toBe(true)
	expect(renamed).toEqual(['Backlog'])
	expect(edit.editing.value).toBe(false)
})

test('Escape leaves the old name; an empty or unchanged name renames nothing', async () => {
	const { edit, renamed, open, key } = setup()
	await open()
	edit.draft.value = 'Other'
	key('Escape')
	// the blur that follows the field going away keeps nothing either
	edit.finish(true)
	await open()
	edit.draft.value = '   '
	key('Enter')
	await open()
	key('Enter')
	expect(renamed).toEqual([])
})

test('a click elsewhere keeps the new name; keys typed in the field do not reach the folder', async () => {
	const { edit, renamed, open } = setup()
	await open()
	const heard: string[] = []
	const listen = (event: KeyboardEvent) => heard.push(event.key)
	input!.addEventListener('keydown', edit.on_key)
	window.addEventListener('keydown', listen)
	for (const name of ['Backspace', 'ArrowLeft', 'a']) {
		input!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
	}
	window.removeEventListener('keydown', listen)
	expect(heard).toEqual([])
	edit.draft.value = 'Backlog'
	edit.finish(true)
	expect(renamed).toEqual(['Backlog'])
})
