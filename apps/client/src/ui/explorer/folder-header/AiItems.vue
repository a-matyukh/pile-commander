<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import type { Position } from '@/domain/Widget'
import type { WorkspaceStore } from '@/domain/Store'
import { t } from '@/i18n'
import { name_target_kind } from '@/services/ai/naming'
import { ai_folder_name, summary_entries, summary_position } from '@/services/ai/summarize'
import { to_folder_container } from '@/services/workspace/folderContainer'
import { is_desktop } from '@/isDesktop'
import { agent_access } from '@/store/agentAccess'
import { credits_available } from '@/services/ai/credits'
import { is_cloud_configured } from '@/services/cloud/client'
import { ai_available, ai_connection, ai_provider_check, ai_ready, ai_signed_in, PILE_AI_OPEN } from '@/store/ai'
import { ai_wallet, load_ai_wallet, record_ai_step } from '@/store/aiWallet'
import { open_bulk_rename } from '@/store/aiBulkRename'
import { open_ideas } from '@/store/aiIdeas'
import { open_sort } from '@/store/aiSort'
import { open_summary } from '@/store/aiSummary'
import { explorer_navigation } from '@/store/explorer/navigation'
import { settings_tab } from '@/store/explorer/settings'
import MenuItem from '@/ui/kit/MenuItem.vue'
import MenuSeparator from '@/ui/kit/MenuSeparator.vue'

/**
 * The folder's AI actions, the same in its header's "AI" button and in the
 * board's menus: a summary of the folder, names by content, sorting into
 * folders and ideas as new notes (an empty folder too). Without a provider
 * and a model the same actions show greyed out, so it is plain what AI can
 * do here, with a line on what is missing and the way to the AI settings
 */
const props = defineProps<{
	workspace: WorkspaceStore
	folder_id: string
	/** Where a board's menu was opened: the summary and the ideas go there */
	anchor?: Position | null
}>()

const container = computed(() => {
	const folder = props.workspace.folders[props.folder_id]
	return folder ? to_folder_container(folder, props.workspace.preview_folders) : null
})
const children = computed(() => container.value?.children ?? [])
const usable = computed(() => ai_available(props.workspace))

/** Notes, folders and images: what a name can be suggested for */
const nameable = computed(() => children.value
	.map(child => ({
		id: child.id,
		name: child.name,
		type: (child.type === 'folder_container' || child.type === 'folder_cover' ? 'folder' : 'file') as 'file' | 'folder',
	}))
	.filter(entry => name_target_kind(entry) !== null))

function summarize() {
	const folder = container.value
	if (!folder) return
	open_summary({
		workspace: props.workspace,
		folder_id: folder.id,
		board_name: ai_folder_name(props.workspace, folder),
		entries: summary_entries(folder.children),
		position: props.anchor ?? summary_position(folder.children),
	})
}

function suggest_names() {
	open_bulk_rename(props.workspace, props.folder_id, nameable.value)
}

function sort_into_folders() {
	const folder = container.value
	if (!folder) return
	open_sort({
		workspace: props.workspace,
		folder_id: folder.id,
		board_name: ai_folder_name(props.workspace, folder),
		entries: summary_entries(folder.children),
	})
}

function generate_ideas() {
	const folder = container.value
	if (!folder) return
	open_ideas({
		workspace: props.workspace,
		folder_id: folder.id,
		board_name: ai_folder_name(props.workspace, folder),
		entries: summary_entries(folder.children),
		anchor: props.anchor ?? null,
	})
}

/** The settings page, on its AI tab */
function open_settings() {
	settings_tab.value = 'ai'
	void explorer_navigation.open_page('settings')
}

function open_account() {
	void explorer_navigation.open_page('account')
}

/**
 * Why the actions are grey: not signed in (Pile Commander AI needs an
 * account; without the cloud, only a provider is possible), no provider
 * set up, or Pile Commander AI with nothing left to spend. `null`: usable
 */
const blocked = computed<'sign_in' | 'provider' | 'no_credits' | null>(() => {
	if (!ai_ready.value) return PILE_AI_OPEN && !ai_signed_in.value && is_cloud_configured ? 'sign_in' : 'provider'
	const wallet = ai_wallet.wallet
	if (ai_connection.value.pile && wallet && ai_wallet.access !== 'free' && credits_available(wallet) <= 0) return 'no_credits'
	return null
})

// the funnel: an empty wallet seen in the menu
watch(blocked, (reason) => {
	if (reason === 'no_credits') record_ai_step('empty_menu_shown')
}, { immediate: true })

// the balance, so an empty wallet greys the actions before a request fails
onMounted(() => {
	if (ai_connection.value.pile && ai_signed_in.value) void load_ai_wallet()
})
</script>

<template>
	<template v-if="blocked">
		<!-- What AI will do here, not yet usable: every action, greyed out -->
		<MenuItem icon="tabler:file-description" :label="t('ai.folder.about_folder')" disabled />
		<MenuItem icon="tabler:forms" :label="t('ai.folder.rename_by_content')" disabled />
		<MenuItem icon="tabler:folders" :label="t('ai.folder.tidy')" disabled />
		<MenuItem icon="tabler:bulb" :label="anchor ? t('board_menu.generate_ideas_here') : t('ai.folder.ideas')" disabled />
		<MenuSeparator />
		<template v-if="blocked === 'sign_in'">
			<!-- the easy way first: an account, and Pile Commander AI works without setup -->
			<p class="hint">{{ t('ai.pile_sign_in_hint') }}</p>
			<MenuItem icon="tabler:user" :label="t('ai.sign_in')" @select="open_account" />
		</template>
		<template v-else-if="blocked === 'no_credits'">
			<p class="hint">{{ t('ai.pile_empty_hint') }}</p>
			<MenuItem icon="tabler:plus" :label="t('ai.top_up')" @select="open_settings" />
		</template>
		<!-- What is missing, exactly: often only the model -->
		<p v-else class="hint">{{ ai_provider_check.ok ? t('ai.setup_model_hint') : t('ai.setup_hint') }}</p>
		<!-- The other way to AI, on the desktop: the person's own agent over MCP -->
		<p v-if="is_desktop && blocked !== 'no_credits'" class="hint">{{ agent_access ? t('ai.agent_on_hint') : t('ai.agent_hint') }}</p>
		<MenuItem v-if="blocked !== 'no_credits'" icon="tabler:settings" :label="t('ai.open_settings')" @select="open_settings" />
	</template>
	<p v-else-if="!usable" class="hint">{{ t('ai.read_only') }}</p>
	<template v-else>
		<MenuItem v-if="children.length" icon="tabler:file-description" :label="t('ai.folder.about_folder')" @select="summarize" />
		<MenuItem
			v-if="nameable.length"
			icon="tabler:forms"
			:label="t('ai.folder.rename_by_content')"
			@select="suggest_names"
		/>
		<MenuItem v-if="children.length > 1" icon="tabler:folders" :label="t('ai.folder.tidy')" @select="sort_into_folders" />
		<MenuItem icon="tabler:bulb" :label="anchor ? t('board_menu.generate_ideas_here') : t('ai.folder.ideas')" @select="generate_ideas" />
	</template>
</template>

<style scoped>
.hint {
	margin: 0;
	padding: 6px 8px 8px;
	font-size: 12px;
	line-height: 1.4;
	color: var(--text-secondary);
	white-space: normal;
}
</style>
