<script setup lang="ts">
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { FOLDER_VIEWS, floor_3d_from_stored, type Floor3D, type FolderView } from '@/domain/Widget'
import type { WorkspaceStore } from '@/domain/Store'
import { t } from '@/i18n'
import { FOLDER_VIEW_META } from '@/store/explorer/folder_header'
import { entry_view } from '@/store/explorer/tree_view'
import DropMenu from '@/ui/kit/DropMenu.vue'
import IconButton from '@/ui/kit/IconButton.vue'
import MenuItem from '@/ui/kit/MenuItem.vue'
import MenuLabel from '@/ui/kit/MenuLabel.vue'
import MenuSeparator from '@/ui/kit/MenuSeparator.vue'
import { EXPLORER_SETTINGS_DEFAULTS, explorer_settings } from '@/store/explorer/settings'
import { xattrs_map } from '@/services/workspace/xattrs'
import { LIST_SORTS } from '@/ui/explorer/views/list_sort'
import { MASONRY_COLUMN_PRESETS, masonryColumnWidth } from '@/ui/workspace/folder-container/masonry/masonryLayout'
import { useCanvasToolbarPrefs } from '@/ui/workspace/folder-container/canvas/useCanvasToolbarPrefs'

const MASONRY_COLUMN_COUNTS = [2, 3, 4, 5, 6] as const

/** Folder view switch. Stored in the folder's attributes, so it survives a restart */
const props = defineProps<{ workspace: WorkspaceStore; folder_id: string; align: 'start' | 'end' }>()

const open = ref(false)
/** Keeps the checkmark on the choice while the attribute is written */
const pending = ref<FolderView | null>(null)

const current = computed<FolderView>(() => {
	if (pending.value) return pending.value
	return entry_view(props.workspace.resolve_folder_data(props.folder_id) ?? undefined)
})
const meta = computed(() => FOLDER_VIEW_META[current.value])

const folder_attrs = computed(() => {
	const data = props.workspace.resolve_folder_data(props.folder_id)
	return data ? xattrs_map(data.xattrs) : {}
})
const masonry_width = computed(() => {
	const width = folder_attrs.value.masonry_column_width
	return masonryColumnWidth(typeof width === 'number' ? width : undefined)
})
const masonry_columns = computed(() => {
	const stored = folder_attrs.value.masonry_columns
	return typeof stored === 'number' ? stored : 0
})
const dashboard_compact = computed(() => folder_attrs.value.dashboard_compact === true)
const floor_3d = computed(() => floor_3d_from_stored(folder_attrs.value.floor_3d))
/** The folder's grid, the canvas's and 3D's alike; shown unless turned off */
const grid_shown = computed(() => folder_attrs.value.show_grid_dots !== false)
const names_shown = computed(() => folder_attrs.value.names_3d === true)
const horizon_shown = computed(() => folder_attrs.value.horizon_3d === true)
/** The canvas's panel at the bottom center; one choice for every canvas */
const canvas_toolbar = useCanvasToolbarPrefs()
function toggle_canvas_toolbar() {
	canvas_toolbar.value = { ...canvas_toolbar.value, hidden: !canvas_toolbar.value.hidden }
}

function set_column_width(width: number) {
	void props.workspace.change_masonry_column_width(props.folder_id, width)
}
function set_columns(count: number) {
	void props.workspace.change_masonry_columns(props.folder_id, count)
}
function toggle_compact() {
	void props.workspace.change_dashboard_compact(props.folder_id, !dashboard_compact.value)
}
function set_floor(floor: Floor3D) {
	void props.workspace.change_floor_3d(props.folder_id, floor)
}

/** A size slider's way back: a double click on it, or the button by its title */
type SizeSetting = 'gallery_icon' | 'list_row'
const is_default = (key: SizeSetting) => explorer_settings[key] === EXPLORER_SETTINGS_DEFAULTS[key]
function reset_size(key: SizeSetting) {
	explorer_settings[key] = EXPLORER_SETTINGS_DEFAULTS[key]
}

function set_view(view: FolderView) {
	if (view === current.value) return
	pending.value = view
	// Errors land in workspace.last_error, which the shell shows
	void props.workspace.change_folder_view(props.folder_id, view)
		.catch(() => {})
		.finally(() => { pending.value = null })
}
</script>

<template>
	<IconButton
		v-if="!workspace.can_write"
		class="hb"
		disabled
		:icon="meta.icon"
		:icon_color="meta.color ?? undefined"
		:icon_size="18"
		:aria-label="t('actions.view')"
		:data-tip="t('actions.view')"
	/>
	<DropMenu v-else v-model:open="open" :width="250" :align="align">
		<template #trigger>
			<IconButton
				class="hb"
				:active="open"
				:icon="meta.icon"
				:icon_color="meta.color ?? undefined"
				:icon_size="18"
				:aria-label="t('actions.view')"
				:data-tip="t('actions.view')"
			/>
		</template>
		<MenuLabel :label="t('view_menu.title')" />
		<MenuItem
			v-for="key in FOLDER_VIEWS"
			:key="key"
			:icon="FOLDER_VIEW_META[key].icon"
			:icon_color="FOLDER_VIEW_META[key].color ?? undefined"
			:label="t(FOLDER_VIEW_META[key].label_key)"
			:checked="key === current"
			keep_open
			@select="set_view(key)"
		/>
		<!-- Gallery's own setting: the icon size, a slider as in Finder -->
		<template v-if="current === 'grid'">
			<MenuSeparator />
			<MenuLabel>
				<span class="lr">
					{{ t('view_menu.icon_size') }}
					<button v-if="!is_default('gallery_icon')" type="button" class="rs" @click="reset_size('gallery_icon')">{{ t('view_menu.reset_size') }}</button>
				</span>
			</MenuLabel>
			<div class="sz" @keydown.stop @pointerdown.stop>
				<Icon icon="tabler:photo" class="sm" />
				<input
					v-model.number="explorer_settings.gallery_icon"
					type="range"
					min="24"
					max="96"
					step="4"
					:aria-label="t('view_menu.icon_size')"
					:data-tip="t('view_menu.reset_hint')"
					@dblclick="reset_size('gallery_icon')"
				>
				<Icon icon="tabler:photo" class="lg" />
			</div>
		</template>
		<!-- List's own setting: the row height, its type and icons along -->
		<template v-if="current === 'list'">
			<MenuSeparator />
			<MenuLabel>
				<span class="lr">
					{{ t('view_menu.row_size') }}
					<button v-if="!is_default('list_row')" type="button" class="rs" @click="reset_size('list_row')">{{ t('view_menu.reset_size') }}</button>
				</span>
			</MenuLabel>
			<div class="sz" @keydown.stop @pointerdown.stop>
				<Icon icon="tabler:list" class="sm" />
				<input
					v-model.number="explorer_settings.list_row"
					type="range"
					min="24"
					max="56"
					step="2"
					:aria-label="t('view_menu.row_size')"
					:data-tip="t('view_menu.reset_hint')"
					@dblclick="reset_size('list_row')"
				>
				<Icon icon="tabler:list" class="lg" />
			</div>
			<MenuSeparator />
			<MenuLabel :label="t('view_menu.sort')" />
			<MenuItem
				v-for="sort in LIST_SORTS"
				:key="sort"
				:label="t(sort === 'type' ? 'view_menu.sort_type' : 'view_menu.sort_folder')"
				:checked="explorer_settings.list_sort === sort"
				keep_open
				@select="explorer_settings.list_sort = sort"
			/>
		</template>
		<template v-if="current === 'masonry'">
			<MenuSeparator />
			<MenuLabel :label="t('view_menu.column_width')" />
			<MenuItem
				v-for="preset in MASONRY_COLUMN_PRESETS"
				:key="preset.id"
				:label="preset.id"
				:checked="masonry_width === preset.width"
				keep_open
				@select="set_column_width(preset.width)"
			/>
			<MenuSeparator />
			<MenuLabel :label="t('view_menu.columns')" />
			<MenuItem
				:label="t('view_menu.columns_auto')"
				:checked="masonry_columns < 1"
				keep_open
				@select="set_columns(0)"
			/>
			<MenuItem
				v-for="count in MASONRY_COLUMN_COUNTS"
				:key="count"
				:label="String(count)"
				:checked="masonry_columns === count"
				keep_open
				@select="set_columns(count)"
			/>
		</template>
		<!-- 3D's own setting: its floor, a table or endless -->
		<template v-if="current === '3d'">
			<MenuSeparator />
			<MenuLabel :label="t('view_menu.floor')" />
			<MenuItem
				icon="tabler:square"
				:label="t('view_menu.floor_table')"
				:checked="floor_3d === 'table'"
				keep_open
				@select="set_floor('table')"
			/>
			<MenuItem
				icon="tabler:infinity"
				:label="t('view_menu.floor_infinite')"
				:checked="floor_3d === 'infinite'"
				keep_open
				@select="set_floor('infinite')"
			/>
			<MenuItem
				icon="tabler:grid-4x4"
				:label="t('view_menu.grid_3d')"
				:checked="grid_shown"
				keep_open
				@select="props.workspace.change_show_grid_dots(props.folder_id, !grid_shown)"
			/>
			<MenuItem
				icon="tabler:tag"
				:label="t('view_menu.names_3d')"
				:checked="names_shown"
				keep_open
				@select="props.workspace.change_option_3d(props.folder_id, 'names_3d', !names_shown)"
			/>
			<MenuItem
				v-if="floor_3d === 'infinite'"
				icon="tabler:sunset-2"
				:label="t('view_menu.horizon_3d')"
				:checked="horizon_shown"
				keep_open
				@select="props.workspace.change_option_3d(props.folder_id, 'horizon_3d', !horizon_shown)"
			/>
		</template>
		<!-- Canvas's own setting: its panel of tools -->
		<template v-if="current === 'canvas'">
			<MenuSeparator />
			<MenuItem
				icon="tabler:tools"
				:label="t('view_menu.toolbar')"
				:checked="!canvas_toolbar.hidden"
				keep_open
				@select="toggle_canvas_toolbar"
			/>
		</template>
		<template v-if="current === 'dashboard'">
			<MenuSeparator />
			<MenuItem
				:label="t('view_menu.compact')"
				:checked="dashboard_compact"
				keep_open
				@select="toggle_compact"
			/>
		</template>
	</DropMenu>
</template>

<style scoped>
.lr {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	width: 100%;
}
.rs {
	border: 0;
	padding: 0;
	background: none;
	font: inherit;
	color: var(--text-accent);
	cursor: pointer;
}
@media (hover: hover) {
	.rs:hover {
		text-decoration: underline;
	}
}
.sz {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 4px 10px 8px;
	color: var(--text-muted);
}
.sz input {
	flex: 1;
	accent-color: var(--fill-accent);
}
.sm {
	font-size: 12px;
}
.lg {
	font-size: 18px;
}
</style>
