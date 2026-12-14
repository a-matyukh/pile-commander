<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import cloud from '@/store/cloud'
import { entry_clipboard } from '@/store/entryClipboard'
import { useRequireWorkspace } from '@/ui/workspace/useWorkspace'
import BulkRemoveDialog from '@/ui/workspace/menu/BulkRemoveDialog.vue'
import RemoveDialog from '@/ui/workspace/menu/RemoveDialog.vue'
import RenameDialog from '@/ui/workspace/menu/RenameDialog.vue'
import FolderChromeActionButton from './FolderChromeActionButton.vue'
import ClipboardBanner from './ClipboardBanner.vue'
import { useFolderContainerScope } from './useFolderContainerScope'
import { useDeleteSelectedWidgets } from './useDeleteSelectedWidgets'
import { useRenameSelected } from './useRenameSelected'
import { useCombineSelectedWidgets } from './useCombineSelectedWidgets'
import { t } from '@/i18n'

const props = defineProps<{
	compact?: boolean
	/** The view handles Delete itself (the Explorer's List and Gallery, DeleteSelectedKeys) */
	no_delete_key?: boolean
}>()

const requireWorkspace = useRequireWorkspace()
const ws = requireWorkspace()
const { container, folderId, isEmbedded } = useFolderContainerScope()
const children = computed(() => container.value?.children ?? [])
const view = computed(() => container.value?.view ?? 'list')
const editingNoteId = ref<string | null>(null)
const isCoarsePointer = useMediaQuery('(pointer: coarse)')

const publicMode = computed(() => !!cloud.publication_view || !!cloud.public_not_found)

const showSelect = computed(() =>
	!isEmbedded
	&& isCoarsePointer.value
	&& ws.can_write
	&& !ws.selection_mode
	&& view.value !== 'canvas'
	&& !publicMode.value,
)

const showDeselect = computed(() =>
	!isEmbedded && ws.can_write && ws.selection_mode,
)

const { dialogRef, removeDialogRef, onConfirm, onConfirmOne, openConfirm, showBulkRemoveButton } =
	useDeleteSelectedWidgets({
		children,
		editingNoteId,
		keys: !props.no_delete_key,
	})

const { renameDialogRef, entry_type, onConfirm: onRenameConfirm } = useRenameSelected(children)

const { showCombineButton, combineSelected } = useCombineSelectedWidgets({
	children,
	folderId,
	view,
})

const showClipboard = computed(() =>
	!isEmbedded && (entry_clipboard.current?.entry_ids.length ?? 0) > 0,
)

// On a phone the panel sits at the bottom, under the thumb and clear of the
// first row; the canvas keeps it on top, its tool dock owns the bottom
const atBottom = computed(() => !isEmbedded && view.value !== 'canvas')

const shown = computed(() =>
	showSelect.value
	|| showDeselect.value
	|| showCombineButton.value
	|| showBulkRemoveButton.value
	|| showClipboard.value,
)
</script>

<template>
	<div class="folder-actions-host">
		<div
			v-if="shown"
			class="folder-actions-panel board-no-drag nodrag nopan"
			:class="{ 'folder-actions-panel--bottom': atBottom }"
			@click.stop
			@dblclick.stop
			@pointerdown.stop
		>
			<FolderChromeActionButton
				v-if="showSelect"
				icon="i-lucide-mouse-pointer-2"
				:label="t('board_chrome.select')"
				:compact="compact"
				@click="ws.enter_selection_mode()"
			/>
			<FolderChromeActionButton
				v-else-if="showDeselect"
				icon="i-lucide-x"
				:label="t('board_chrome.deselect')"
				:compact="compact"
				@click="ws.exit_selection_mode()"
			/>
			<FolderChromeActionButton
				icon="i-lucide-folders"
				:label="t('board_chrome.combine_selected')"
				:text="t('board_chrome.combine')"
				:visible="showCombineButton"
				:compact="compact"
				@click="() => void combineSelected()"
			/>
			<FolderChromeActionButton
				icon="i-lucide-trash-2"
				:label="t('board_chrome.remove_selected')"
				:text="t('board_menu.remove')"
				:visible="showBulkRemoveButton"
				:compact="compact"
				@click="openConfirm"
			/>
			<ClipboardBanner v-if="!isEmbedded" />
		</div>
		<div class="folder-actions-dialog">
			<RemoveDialog ref="removeDialogRef" name="" type="file" @confirm="onConfirmOne" />
			<BulkRemoveDialog ref="dialogRef" @confirm="onConfirm" />
			<RenameDialog
				ref="renameDialogRef"
				initial_name=""
				:entry_type="entry_type"
				@confirm="onRenameConfirm"
			/>
		</div>
	</div>
</template>

<style scoped>
.folder-actions-host {
	position: absolute;
	inset: 0;
	pointer-events: none;
}

.folder-actions-panel {
	position: absolute;
	z-index: 20;
	top: 0.5rem;
	left: 0.75rem;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 0.5rem;
	max-width: calc(100% - 1.5rem);
	pointer-events: auto;
	user-select: none;
	-webkit-user-select: none;
	-webkit-touch-callout: none;
}

.folder-actions-panel--bottom {
	top: auto;
	bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px));
	left: 50%;
	transform: translateX(-50%);
	justify-content: center;
	width: max-content;
}

.folder-actions-panel--bottom :deep(.folder-chrome-action-btn) {
	min-height: 36px;
	padding: 0.375rem 0.875rem;
	border-radius: 999px;
	font-size: 13px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

.folder-actions-dialog {
	position: absolute;
	width: 0;
	height: 0;
	overflow: visible;
	pointer-events: auto;
}
</style>
