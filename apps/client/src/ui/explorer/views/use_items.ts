import { useEventListener } from '@vueuse/core'
import { computed, reactive, ref } from 'vue'
import type { FolderRef } from '@/domain/Drive'
import type { WorkspaceStore } from '@/domain/Store'
import type { FolderContainerWidgetChild } from '@/domain/Widget'
import { is_desktop } from '@/isDesktop'
import { explorer_drives } from '@/store/explorer/drives'
import { standard_folder_icon, system_folder_name } from '@/store/explorer/folder_cover'
import { entry_can_rename, folder_menu_node, remove_file_confirm_text } from '@/store/explorer/folder_menu'
import { trash_sync_note } from '@/store/explorer/share'
import { explorer_tree } from '@/store/explorer/tree'
import { tree_item_for } from '@/store/explorer/tree_item'
import { keys_elsewhere, rename_hotkey_target } from '@/ui/explorer/folder_keys'
import { use_home } from '@/ui/explorer/folder-header/use_folder_place'
import { click_keys, click_selection } from './click_selection'
import { file_glyph, folder_glyph, type ItemGlyph } from './item_glyph'

/** Whether a mouse button is down now, whatever an event's `buttons` says */
let pressed = false
if (typeof window !== 'undefined') {
	window.addEventListener('pointerdown', () => { pressed = true }, { capture: true })
	window.addEventListener('pointerup', () => { pressed = false }, { capture: true })
	window.addEventListener('pointercancel', () => { pressed = false }, { capture: true })
}

/** Run once the mouse button is up, so a menu opened under the pointer is not the release's pick */
export function after_pointer_release(run: () => void) {
	if (!pressed) return run()
	window.addEventListener('pointerup', () => { setTimeout(run) }, { once: true, capture: true })
}

/**
 * What every view of the new interface does with the open folder's items:
 * their icon and name, selecting, the "⋯" menu (also on a right click), and
 * the rename and trash dialogs it opens. List and Gallery share it
 */
export function use_items(source: () => {
	workspace: WorkspaceStore
	location: FolderRef
	container: { children: readonly FolderContainerWidgetChild[] }
}) {
	const home = use_home()
	const is_folder = (child: FolderContainerWidgetChild) => child.type !== 'file'
	const child_ref = (child: FolderContainerWidgetChild): FolderRef => ({ ...source().location, folder_id: child.id })

	/** An item's attributes as the open folder's read lists them (the view, the cover) */
	function listed(child: FolderContainerWidgetChild) {
		const { workspace, location } = source()
		return workspace.folders[location.folder_id]?.children.find(entry => entry.id === child.id)
	}

	/**
	 * A folder's attributes, newest first: the icon and the cover are written
	 * on the folder itself, so its own read wins over the open folder's list
	 */
	function folder_xattrs(child: FolderContainerWidgetChild) {
		return source().workspace.folders[child.id]?.xattrs ?? listed(child)?.xattrs
	}

	function glyph(child: FolderContainerWidgetChild): ItemGlyph {
		if (!is_folder(child)) return file_glyph(child.name)
		return folder_glyph(folder_xattrs(child), standard_folder_icon(child_ref(child), home.value))
	}

	function cover(child: FolderContainerWidgetChild): string | undefined {
		return is_folder(child) ? folder_xattrs(child)?.find(xattr => xattr.name === 'cover')?.value : undefined
	}

	function display_name(child: FolderContainerWidgetChild): string {
		return is_folder(child) ? system_folder_name(child_ref(child), home.value) ?? child.name : child.name
	}

	const menus = reactive<Record<string, boolean>>({})

	function select(child: FolderContainerWidgetChild) {
		source().workspace.set_selection([child.id])
	}

	/** The last item clicked without Shift: where a Shift click's range starts */
	let anchor: string | null = null

	/**
	 * A click on an item, as in Finder (click_selection.ts): alone it selects
	 * the item or clears it when it was the only one; ⌘ adds or takes out,
	 * Shift selects a range in the shown order. A double click's second click
	 * keeps what the first did
	 */
	function click(child: FolderContainerWidgetChild, event: MouseEvent) {
		const { workspace, container } = source()
		if (event.detail > 1) return
		// The panel's "Select" on a phone: a tap adds or takes out, as ⌘ does
		const keys = click_keys(event)
		if (workspace.selection_mode) keys.toggle = true
		const next = click_selection(
			container.children.map(item => item.id),
			workspace.selection,
			anchor,
			child.id,
			keys,
		)
		anchor = next.anchor
		if (next.selection.length) workspace.set_selection(next.selection)
		else workspace.clear_selection()
	}

	/**
	 * The items a menu on `child` acts on: every selected item of this folder
	 * when it is one of two or more, as on a board; otherwise null (its own menu)
	 */
	function group(child: FolderContainerWidgetChild): FolderContainerWidgetChild[] | null {
		const { workspace, container } = source()
		if (!workspace.is_selected(child.id)) return null
		const selected = container.children.filter(item => workspace.is_selected(item.id))
		return selected.length > 1 ? selected : null
	}

	/** A menu opened on an item: a selected one keeps the others, as in Finder */
	function context_select(child: FolderContainerWidgetChild) {
		source().workspace.context_select(child.id)
	}

	/** A click on the free space around the items clears the selection, as on a board */
	function blank_click(event: MouseEvent) {
		if (!(event.target as Element | null)?.closest('[data-item-id]')) source().workspace.clear_selection()
	}

	/**
	 * A right click opens the item's menu once the button is up: macOS fires
	 * `contextmenu` on press (WebKit with `buttons` at 0), and a menu opened
	 * under the pointer would take the release as a pick
	 */
	function open_menu(child: FolderContainerWidgetChild) {
		context_select(child)
		after_pointer_release(() => { menus[child.id] = true })
	}

	/** The dialog closes itself before it hands the name over: the item stays until then */
	const renaming = ref<FolderContainerWidgetChild | null>(null)
	const rename_open = ref(false)
	function start_rename(child: FolderContainerWidgetChild) {
		renaming.value = child
		rename_open.value = true
	}

	/** A folder goes through the tree, so a path that changes on disk keeps bookmarks and the open place */
	function rename(name: string) {
		const child = renaming.value
		if (!child || name === child.name) return
		if (!is_folder(child)) {
			void source().workspace.rename(child.id, name)
			return
		}
		const ref = child_ref(child)
		const item = tree_item_for(ref)
		if (item) void explorer_tree.rename_folder(item, folder_menu_node(ref), name)
		else void source().workspace.rename(child.id, name)
	}

	function can_rename(child: FolderContainerWidgetChild): boolean {
		const { workspace } = source()
		const ref = child_ref(child)
		return entry_can_rename(
			{ type: is_folder(child) ? 'folder' : 'file' },
			ref,
			{
				item: tree_item_for(ref),
				can_write: workspace.can_write,
				desktop: is_desktop,
				home: home.value,
			},
		)
	}

	useEventListener(window, 'keydown', (event: KeyboardEvent) => {
		if (keys_elsewhere(event) || rename_open.value) return
		const { workspace, container } = source()
		const child = rename_hotkey_target(event, workspace.selection, container.children)
		if (!child || !can_rename(child)) return
		event.preventDefault()
		start_rename(child)
	})

	const trashing = ref<FolderContainerWidgetChild | null>(null)
	const trash_open = computed({
		get: () => trashing.value !== null,
		set: (open: boolean) => { if (!open) trashing.value = null },
	})
	/** What the ask before removing a file says: to the drive's trash, or for good where it has none */
	const trash_text = computed(() => remove_file_confirm_text(explorer_drives.drive(source().location.drive_id)))
	/** What the trash does to the synced copy of this file */
	const trash_sync = computed(() => {
		const child = trashing.value
		return child ? trash_sync_note(child_ref(child), is_folder(child) ? 'folder' : 'file') : null
	})
	function trash() {
		const child = trashing.value
		trashing.value = null
		if (child) void source().workspace.remove(child.id)
	}

	return reactive({
		is_folder,
		child_ref,
		glyph,
		cover,
		display_name,
		menus,
		select,
		group,
		context_select,
		click,
		blank_click,
		open_menu,
		renaming,
		rename_open,
		start_rename,
		rename,
		trashing,
		trash_open,
		trash_text,
		trash_sync,
		trash,
	})
}

export type Items = ReturnType<typeof use_items>
