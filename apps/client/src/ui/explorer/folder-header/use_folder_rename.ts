import { computed, type Ref } from 'vue'
import type { FolderRef } from '@/domain/Drive'
import type { WorkspaceStore } from '@/domain/Store'
import { is_desktop } from '@/isDesktop'
import cloud from '@/store/cloud'
import { folder_menu_items, folder_menu_node } from '@/store/explorer/folder_menu'
import { explorer_tree } from '@/store/explorer/tree'
import { tree_item_for } from '@/store/explorer/tree_item'
import { use_home } from './use_folder_place'

/**
 * The open folder's name, renamed where it is shown: the same rule as
 * "Rename" in its "⋯" menu. Not while a file is open: the title is the file's
 */
export function use_folder_rename(
	location: Ref<FolderRef | null>,
	workspace: Ref<WorkspaceStore | null>,
	file_id: Ref<string | null>,
) {
	const home = use_home()
	const can_rename = computed(() => {
		const folder = location.value
		if (!folder || !workspace.value || file_id.value) return false
		return folder_menu_items(folder, {
			item: tree_item_for(folder),
			can_write: workspace.value.can_write,
			desktop: is_desktop,
			home: home.value,
			owner: folder.drive_id === 'cloud' && cloud.role_of(folder.root_id) === 'owner',
		}).rename
	})

	function rename(name: string) {
		const folder = location.value
		const item = folder ? tree_item_for(folder) : null
		if (folder && item) void explorer_tree.rename_folder(item, folder_menu_node(folder), name)
	}

	return { can_rename, rename }
}
