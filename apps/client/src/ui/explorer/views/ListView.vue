<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { Icon } from '@iconify/vue'
import type { FolderRef } from '@/domain/Drive'
import type { WorkspaceStore } from '@/domain/Store'
import type { FolderContainerWidget } from '@/domain/Widget'
import { t } from '@/i18n'
import { entry_is_dimmed } from '@/store/hiddenPaths'
import { format_bytes } from '@/utils/format_bytes'
import { explorer_settings } from '@/store/explorer/settings'
import ItemDialogs from './ItemDialogs.vue'
import ItemMenu from './ItemMenu.vue'
import { sort_list } from './list_sort'
import { use_items } from './use_items'

/**
 * "List", as in the prototype: one row per item with its icon, name, size
 * and "⋯". A click selects, a double click opens, a right click opens the
 * item's menu. "Modified" waits for a file manager that reports it (BACKLOG.md)
 */
const props = defineProps<{ workspace: WorkspaceStore; container: FolderContainerWidget; location: FolderRef }>()

/** In the order the View menu's "Sort" sets; a Shift click's range follows it */
const children = computed(() => sort_list(props.container.children, explorer_settings.list_sort))
const items = use_items(() => ({ workspace: props.workspace, location: props.location, container: { children: children.value } }))

/** File sizes, read a few at a time; folders show a dash */
const sizes = reactive(new Map<string, string>())
let reading = 0
const waiting: string[] = []
function read_sizes() {
	while (reading < 4 && waiting.length) {
		const id = waiting.shift()!
		reading += 1
		props.workspace.file_manager.entry_size(id)
			.then(bytes => { sizes.set(id, format_bytes(bytes)) })
			.catch(() => { sizes.set(id, '—') })
			.finally(() => { reading -= 1; read_sizes() })
	}
}
watch(children, (list) => {
	for (const child of list) {
		if (items.is_folder(child) || sizes.has(child.id) || waiting.includes(child.id)) continue
		waiting.push(child.id)
	}
	read_sizes()
}, { immediate: true })
</script>

<template>
	<div class="lv" :style="{ '--row': explorer_settings.list_row + 'px' }" @click="items.blank_click">
		<div class="li head">
			<span class="hn">{{ t('list.name') }}</span>
			<span class="rt">{{ t('list.size') }}</span>
			<span class="ct">{{ t('list.actions') }}</span>
		</div>
		<div
			v-for="child in children"
			:key="child.id"
			class="li"
			:class="{ s: workspace.is_selected(child.id), hid: entry_is_dimmed(child.name, child.id), cut: workspace.is_cut(child.id) }"
			:data-item-id="child.id"
			@click="items.click(child, $event)"
			@dblclick="workspace.open(child)"
			@contextmenu.prevent="items.open_menu(child)"
		>
			<span class="n">
				<Icon :icon="items.glyph(child).icon" :class="{ plain: items.glyph(child).plain }" :style="{ color: items.glyph(child).color }" />
				<span class="nm">{{ items.display_name(child) }}</span>
			</span>
			<span class="m rt">{{ items.is_folder(child) ? '—' : sizes.get(child.id) ?? '' }}</span>
			<ItemMenu :items="items" :child="child" :workspace="workspace" :container="container" />
		</div>
		<p v-if="!children.length" class="none">{{ t('list.empty') }}</p>
		<ItemDialogs :items="items" />
	</div>
</template>

<style scoped>
/* The View menu's "Row size" sets --row; the type and icons follow it (13px and 16px at 32) */
.lv {
	--row-h: var(--row);
	min-height: 100%;
	user-select: none;
	-webkit-user-select: none;
}
.li {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 90px 90px;
	align-items: center;
	height: var(--row-h);
	font-size: calc(var(--row-h) * .4);
	padding: 0 16px;
	border-bottom: 0.5px solid var(--border);
	color: var(--text-primary);
	cursor: default;
}
.li.head {
	height: 30px;
	font-size: 11px;
	color: var(--text-muted);
}
.n {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	white-space: nowrap;
	overflow: hidden;
}
.n :deep(svg) {
	font-size: calc(var(--row-h) * .5);
	flex: none;
}
.nm {
	overflow: hidden;
	text-overflow: ellipsis;
}
.plain {
	color: var(--text-secondary);
}
.m {
	font-size: calc(var(--row-h) * .375);
	color: var(--text-muted);
}
.rt {
	text-align: right;
}
.ct {
	text-align: center;
}
.hn {
	padding-left: 2px;
}
.li.hid .n,
.li.cut .n {
	opacity: .5;
}
.li.s {
	background: var(--bg-accent);
	color: var(--text-accent);
}
.li.s .plain {
	color: var(--text-accent);
}
.none {
	margin: 0;
	padding: 16px;
	font-size: 12px;
	color: var(--text-muted);
}
.explorer.lg .lv {
	--row-h: calc(var(--row) * 1.3);
}
.explorer.lg .li {
	grid-template-columns: minmax(0, 1fr) 104px 104px;
}
.explorer.lg .li.head {
	height: 30px;
}
.explorer.lg .hn {
	padding-left: 2.5px;
}
</style>
