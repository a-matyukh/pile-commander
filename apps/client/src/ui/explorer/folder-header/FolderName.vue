<script setup lang="ts">
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import { t } from '@/i18n'
import { use_folder_name_edit } from './folder_name_edit'

/**
 * The open folder's name in the header or the path. Where it may be renamed,
 * a pointer over it lights it up with a pencil, and a click turns it into a
 * field (folder_name_edit.ts)
 */
const props = defineProps<{ name: string; can_rename?: boolean }>()
const emit = defineEmits<{ rename: [name: string] }>()

const field = ref<HTMLInputElement | null>(null)
const { editing, draft, start, finish, on_key } = use_folder_name_edit({
	name: () => props.name,
	can_rename: () => !!props.can_rename,
	rename: name => emit('rename', name),
	field,
})
</script>

<template>
	<input
		v-if="editing"
		ref="field"
		v-model="draft"
		class="fn-input"
		:size="Math.max(draft.length, 4)"
		:aria-label="t('menu.rename')"
		autocomplete="off"
		spellcheck="false"
		@keydown="on_key"
		@blur="finish(true)"
	>
	<button
		v-else-if="can_rename"
		type="button"
		class="fn-edit"
		:data-tip="t('menu.rename')"
		@click="start"
	>
		<span class="fn-text">{{ name }}</span>
		<Icon icon="tabler:pencil" class="fn-pen" aria-hidden="true" />
	</button>
	<span v-else class="fn-text">{{ name }}</span>
</template>

<style scoped>
/* The light around the name reaches 6px past its text: whoever holds it
   (the header's title, the path's last step) moves it 6px left, so the text
   stays where a name that cannot be renamed stands */
.fn-text {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	min-width: 0;
}
.fn-edit {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	min-width: 0;
	max-width: 100%;
	padding: 1px 6px;
	border: 0;
	border-radius: 6px;
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: left;
	cursor: text;
}
.fn-pen {
	flex: none;
	font-size: 0.8em;
	color: var(--text-muted);
	opacity: 0;
	transition: opacity 120ms ease-out;
}
@media (hover: hover) {
	.fn-edit:hover {
		background: var(--hv);
	}
	.fn-edit:hover .fn-pen {
		opacity: 1;
	}
}
.fn-edit:focus-visible {
	outline: none;
	box-shadow: 0 0 0 3px var(--bg-accent);
}
.fn-edit:focus-visible .fn-pen {
	opacity: 1;
}
.fn-input {
	min-width: 4ch;
	max-width: 100%;
	padding: 1px 5px;
	border: 0.5px solid var(--fill-accent);
	border-radius: 6px;
	box-shadow: 0 0 0 3px var(--bg-accent);
	background: var(--surface-2);
	color: var(--text-primary);
	font: inherit;
	outline: none;
	box-sizing: border-box;
}
</style>
