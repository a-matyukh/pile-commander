<script setup lang="ts">
import { ref } from 'vue'
import type { WorkspaceStore } from '@/domain/Store'
import type { FolderContainerWidget, FolderContainerWidgetChild } from '@/domain/Widget'
import { t } from '@/i18n'
import DropMenu from '@/ui/kit/DropMenu.vue'
import MenuItem from '@/ui/kit/MenuItem.vue'
import MenuLabel from '@/ui/kit/MenuLabel.vue'
import MenuSeparator from '@/ui/kit/MenuSeparator.vue'
import { delete_key_hint } from '@/ui/kit/delete_key'
import { mod_key_hint } from '@/ui/kit/mod_key'
import BulkRemoveDialog from '@/ui/workspace/menu/BulkRemoveDialog.vue'
import { useCombineSelectedWidgets } from '@/ui/workspace/folder-container/useCombineSelectedWidgets'
import type { Items } from './use_items'

/**
 * The menu of an item that is one of several selected, in List and Gallery:
 * what the selection panel and a file's menu do, for all of them at once
 * (as a board's menu does). Open and Rename are one item's: they stay out
 */
const props = defineProps<{
	items: Items
	workspace: WorkspaceStore
	container: FolderContainerWidget
	selected: FolderContainerWidgetChild[]
}>()
const open = defineModel<boolean>('open', { default: false })

const ids = () => props.selected.map(child => child.id)

const { combineSelected } = useCombineSelectedWidgets({
	children: () => props.container.children,
	folderId: () => props.container.id,
	view: () => props.container.view,
})

const remove_dialog = ref<InstanceType<typeof BulkRemoveDialog> | null>(null)
function ask_remove() {
	remove_dialog.value?.open(props.selected.map(child => ({
		id: child.id,
		name: child.name,
		isFolder: child.type !== 'file',
	})))
}
async function remove(payload: { ids: string[] }) {
	await props.workspace.remove_entries(payload.ids)
	props.workspace.exit_selection_mode()
}
</script>

<template>
	<DropMenu v-model:open="open" :width="240" align="end">
		<template #trigger>
			<slot name="trigger" />
		</template>
		<MenuLabel :label="t('item.selected_count', { count: selected.length })" />
		<MenuItem v-if="workspace.can_write" icon="tabler:cut" :label="t('menu.cut')" :shortcut="mod_key_hint('X')" @select="workspace.cut_entries(ids())" />
		<MenuItem icon="tabler:copy" :label="t('menu.copy')" :shortcut="mod_key_hint('C')" @select="workspace.copy_entries(ids())" />
		<template v-if="workspace.can_write">
			<MenuItem icon="tabler:copy-plus" :label="t('menu.duplicate')" :shortcut="mod_key_hint('D')" @select="workspace.duplicate_entries(ids())" />
			<MenuItem icon="tabler:folders" :label="t('board_chrome.combine')" @select="() => void combineSelected()" />
			<MenuSeparator />
			<MenuItem icon="tabler:trash" :label="t(items.trash_text.confirm)" :shortcut="delete_key_hint" @select="ask_remove" />
		</template>
	</DropMenu>
	<BulkRemoveDialog ref="remove_dialog" @confirm="remove" />
</template>
