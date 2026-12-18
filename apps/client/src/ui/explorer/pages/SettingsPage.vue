<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { is_desktop } from '@/isDesktop'
import DesktopUpdateControls from '@/ui/app/DesktopUpdateControls.vue'
import ChangelogFeed from '@/ui/app/changelog/ChangelogFeed.vue'
import { t } from '@/i18n'
import { explorer_language } from '@/store/explorer/language'
import { explorer_settings, path_in_header, settings_ai_view, settings_tab, SETTINGS_TABS as TABS } from '@/store/explorer/settings'
import { show_hidden_files } from '@/store/showHiddenFiles'
import { add_hidden_path, display_hidden_path, hidden_paths, remove_hidden_path } from '@/store/hiddenPaths'
import { explorer_home } from '@/store/explorer/home'
import { agent_access } from '@/store/agentAccess'
import { ai_ready, ai_source, ai_source_choice, PILE_AI_OPEN } from '@/store/ai'
import AiSettingsSection from '@/ui/ai/AiSettingsSection.vue'
import PileAiSection from '@/ui/ai/PileAiSection.vue'
import { AGENT_LOGO } from '@/ui/ai/agentLogos'
import Button from '@/ui/kit/Button.vue'
import Segmented from '@/ui/kit/Segmented.vue'
import Select from '@/ui/kit/Select.vue'
import Switch from '@/ui/kit/Switch.vue'
import TextField from '@/ui/kit/TextField.vue'
import SettingRow from './SettingRow.vue'
import ViewChoice from './ViewChoice.vue'

const tabs = TABS

const path_draft = ref('')
const path_invalid = ref(false)
watch(path_draft, () => { path_invalid.value = false })

/**
 * The ways to AI, side by side at the top of the "AI" tab: Pile Commander
 * AI (credits, no key), the person's own provider, and their own agent over
 * MCP (desktop only). The first two are where the ✨ actions go: choosing
 * one of them chooses the source. Opens on the source in use, or on the
 * agent when that is what is set up
 */
type AiMode = 'pile' | 'model' | 'agent'
const ai_mode = ref<AiMode>(
	PILE_AI_OPEN && settings_ai_view.value === 'pile'
		? 'pile'
		: is_desktop && agent_access.value && !ai_ready.value ? 'agent' : ai_source.value === 'pile' ? 'pile' : 'model',
)
settings_ai_view.value = null
watch(ai_mode, (mode) => {
	if (mode === 'pile') ai_source_choice.value = 'pile'
	else if (mode === 'model') ai_source_choice.value = 'provider'
})
const ai_mode_options = computed(() => [
	...(PILE_AI_OPEN ? [{ value: 'pile' as const, label: t('ai_settings.mode_pile'), icon: 'lucide:sparkles' }] : []),
	{ value: 'model' as const, label: t('ai_settings.mode_model'), icon: 'tabler:server-2' },
	...(is_desktop
		? [{
				value: 'agent' as const,
				label: t('ai_settings.mode_agent'),
				icons_after: [AGENT_LOGO.claude, AGENT_LOGO.openai, AGENT_LOGO.cursor, AGENT_LOGO.antigravity],
			}]
		: []),
])

function submit_hidden_path() {
	const result = add_hidden_path(path_draft.value, explorer_home.value)
	path_invalid.value = result === 'invalid'
	if (result !== 'invalid') path_draft.value = ''
}

/**
 * The settings page, as in the prototype: "Interface" (path, bookmarks,
 * size, colors…), "AI" (the current app's AI settings) and "Other".
 * Each setting applies at once and stays on this device
 */
</script>

<template>
	<TabsRoot v-model="settings_tab" class="settings">
		<TabsList class="tabs" :aria-label="t('page.settings')">
			<TabsTrigger v-for="tab in tabs" :key="tab" :value="tab" class="tab">{{ t(`settings.tabs.${tab}`) }}</TabsTrigger>
		</TabsList>
		<TabsContent value="interface" class="pane">
			<div class="sh">{{ t('settings.path') }}</div>
			<div class="card">
				<SettingRow :title="t('settings.path_visible')" :description="t('settings.path_visible_d')">
					<ViewChoice
						v-model="explorer_settings.path_visible"
						:options="[
							{ value: true, label: t('settings.show'), mini: 'path_shown' },
							{ value: false, label: t('settings.hide'), mini: 'path_hidden' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.path_place')" :description="t('settings.path_place_d')" :disabled="!explorer_settings.path_visible">
					<ViewChoice
						v-model="explorer_settings.path_place"
						:disabled="!explorer_settings.path_visible"
						:options="[
							{ value: 'header', label: t('settings.path_place_header'), mini: 'path_header' },
							{ value: 'top', label: t('settings.path_place_top'), mini: 'path_top' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.path_full')" :description="t('settings.path_full_d')" :disabled="!explorer_settings.path_visible">
					<ViewChoice
						v-model="explorer_settings.path_full"
						:disabled="!explorer_settings.path_visible"
						:options="[
							{ value: true, label: t('settings.path_full_yes'), mini: 'path_full' },
							{ value: false, label: t('settings.path_full_no'), mini: 'path_name' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.header_style')" :description="t('settings.header_style_d')" :disabled="!path_in_header">
					<ViewChoice
						v-model="explorer_settings.header_style"
						:disabled="!path_in_header"
						:options="[
							{ value: 'two_lines', label: t('settings.header_two_lines'), mini: 'header_two_lines' },
							{ value: 'compact', label: t('settings.header_compact'), mini: 'header_compact' },
						]"
					/>
				</SettingRow>
				<SettingRow
					:title="t('settings.actions')"
					:description="path_in_header ? t('settings.actions_d_locked') : t('settings.actions_d')"
					:disabled="path_in_header"
				>
					<ViewChoice
						v-model="explorer_settings.actions_on_top"
						:disabled="path_in_header"
						:options="[
							{ value: false, label: t('settings.actions_separate'), mini: 'actions_separate' },
							{ value: true, label: t('settings.actions_top'), mini: 'actions_top' },
						]"
					/>
				</SettingRow>
			</div>

			<div class="sh">{{ t('settings.bookmarks') }}</div>
			<div class="card">
				<SettingRow :title="t('settings.bookmarks_bar')" :description="t('settings.bookmarks_bar_d')">
					<ViewChoice
						v-model="explorer_settings.bookmarks_visible"
						:options="[
							{ value: true, label: t('settings.show'), mini: 'bookmarks_shown' },
							{ value: false, label: t('settings.hide'), mini: 'bookmarks_hidden' },
						]"
					/>
				</SettingRow>
				<SettingRow
					:title="t('settings.bookmarks_style')"
					:description="t('settings.bookmarks_style_d')"
					:disabled="!explorer_settings.bookmarks_visible"
				>
					<ViewChoice
						v-model="explorer_settings.bookmarks_style"
						:disabled="!explorer_settings.bookmarks_visible"
						:options="[
							{ value: 'pills', label: t('settings.bookmarks_pills'), mini: 'bookmarks_pills' },
							{ value: 'list', label: t('settings.bookmarks_list'), mini: 'bookmarks_list' },
						]"
					/>
				</SettingRow>
			</div>

			<div class="sh">{{ t('settings.interface') }}</div>
			<div class="card">
				<SettingRow :title="t('settings.language')" :description="t('settings.language_d')">
					<!-- A list, not a segmented control: the languages keep coming.
					     Each language is named in itself -->
					<Select
						v-model="explorer_language"
						:width="180"
						:options="[
							{ value: 'system', label: t('settings.language_system') },
							{ value: 'en', label: 'English' },
							{ value: 'de', label: 'Deutsch' },
							{ value: 'es', label: 'Español' },
							{ value: 'fr', label: 'Français' },
							{ value: 'it', label: 'Italiano' },
							{ value: 'pt', label: 'Português' },
							{ value: 'ja', label: '日本語' },
							{ value: 'zh', label: '简体中文' },
							{ value: 'ru', label: 'Русский' },
						]"
					/>
				</SettingRow>
				<SettingRow
					:title="t('settings.size')"
					:description="t('settings.size_d')"
				>
					<ViewChoice
						v-model="explorer_settings.size"
						:options="[
							{ value: 'auto', label: t('settings.size_auto'), mini: 'size_auto' },
							{ value: 'normal', label: t('settings.size_normal'), mini: 'size_normal' },
							{ value: 'large', label: t('settings.size_large'), mini: 'size_large' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.text_smoothing')" :description="t('settings.text_smoothing_d')">
					<Segmented
						v-model="explorer_settings.text_smoothing"
						class="seg-row"
						:options="[
							{ value: 'system', label: t('settings.text_system') },
							{ value: 'thin', label: t('settings.text_thin') },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.menu_animation')" :description="t('settings.menu_animation_d')">
					<Switch v-model="explorer_settings.menu_animation" />
				</SettingRow>
				<SettingRow :title="t('settings.menu_shadow')" :description="t('settings.menu_shadow_d')">
					<Switch v-model="explorer_settings.menu_shadow" />
				</SettingRow>
				<SettingRow :title="t('settings.motion_3d')" :description="t('settings.motion_3d_d')">
					<Segmented
						v-model="explorer_settings.motion_3d"
						class="seg-row"
						:options="[
							{ value: 'system', label: t('settings.motion_system') },
							{ value: 'on', label: t('settings.motion_on') },
							{ value: 'off', label: t('settings.motion_off') },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.footer')" :description="t('settings.footer_d')">
					<ViewChoice
						v-model="explorer_settings.footer_buttons"
						:options="[
							{ value: 'icon', label: t('settings.footer_icons'), mini: 'footer_icons' },
							{ value: 'text', label: t('settings.footer_text'), mini: 'footer_text' },
							{ value: 'both', label: t('settings.footer_both'), mini: 'footer_both' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.trash')" :description="t('settings.trash_d')">
					<ViewChoice
						v-model="explorer_settings.trash_button"
						:options="[
							{ value: 'icon', label: t('settings.trash_icon'), mini: 'trash_icon' },
							{ value: 'text', label: t('settings.trash_text'), mini: 'trash_text' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.home')" :description="t('settings.home_d')">
					<Segmented
						v-model="explorer_settings.home_icon"
						class="seg-row"
						:options="[
							{ value: 'tilde', label: t('settings.home_tilde'), glyph: '~' },
							{ value: 'house', label: t('settings.home_house'), icon: 'tabler:home' },
						]"
					/>
				</SettingRow>
			</div>

			<div class="sh">{{ t('settings.colors') }}</div>
			<div class="card">
				<SettingRow :title="t('settings.panels')" :description="t('settings.panels_d')">
					<ViewChoice
						v-model="explorer_settings.gray_panels"
						:options="[
							{ value: false, label: t('settings.white'), mini: 'panels_white' },
							{ value: true, label: t('settings.gray'), mini: 'panels_gray' },
						]"
					/>
				</SettingRow>
				<SettingRow :title="t('settings.content')" :description="t('settings.content_d')">
					<ViewChoice
						v-model="explorer_settings.gray_content"
						:options="[
							{ value: false, label: t('settings.white'), mini: 'content_white' },
							{ value: true, label: t('settings.gray'), mini: 'content_gray' },
						]"
					/>
				</SettingRow>
			</div>

		</TabsContent>
		<TabsContent value="ai" class="pane">
			<!-- one way only (the web before Pile Commander AI opens): no switch, the old heading -->
			<div v-if="ai_mode_options.length > 1" class="ai-mode">
				<Segmented v-model="ai_mode" class="ai-mode-seg" :options="ai_mode_options" />
				<p class="ai-mode-d">{{ t(`ai_settings.mode_${ai_mode}_d`) }}</p>
			</div>
			<div v-if="ai_mode === 'pile'" class="card">
				<PileAiSection />
			</div>
			<template v-else-if="ai_mode === 'model'">
				<div v-if="ai_mode_options.length === 1" class="sh">{{ t('ai_settings.group_providers') }}</div>
				<div class="card">
					<AiSettingsSection bare part="providers" />
				</div>
			</template>
			<template v-else>
				<div class="card">
					<AiSettingsSection bare part="mcp" />
				</div>
			</template>
		</TabsContent>
		<TabsContent value="other" class="pane">
			<div class="sh">{{ t('settings.files') }}</div>
			<div class="card">
				<SettingRow :title="t('settings.hidden_files')" :description="t('settings.hidden_files_d')">
					<Switch v-model="show_hidden_files" />
				</SettingRow>
				<div class="hpaths">
					<div>
						<div>{{ t('settings.hidden_paths') }}</div>
						<div class="hd">{{ t('settings.hidden_paths_d') }}</div>
					</div>
					<ul v-if="hidden_paths.length" class="hlist">
						<li v-for="path in hidden_paths" :key="path">
							<span class="hp" :title="path">{{ display_hidden_path(path, explorer_home) }}</span>
							<Button variant="link" @click="remove_hidden_path(path)">{{ t('settings.hidden_paths_remove') }}</Button>
						</li>
					</ul>
					<form class="hadd" @submit.prevent="submit_hidden_path">
						<TextField
							v-model="path_draft"
							placeholder="~/Library"
							autocomplete="off"
							:invalid="path_invalid"
						/>
						<Button type="submit" :disabled="!path_draft.trim()">{{ t('settings.hidden_paths_add') }}</Button>
					</form>
				</div>
			</div>


			</TabsContent>
		<TabsContent value="updates" class="pane">
			<div v-if="is_desktop" class="card pad">
				<DesktopUpdateControls />
			</div>
			<div class="sh">{{ t('whats_new.title') }}</div>
			<div class="card pad">
				<ChangelogFeed />
			</div>
		</TabsContent>
	</TabsRoot>
</template>

<style scoped>
.settings {
	padding: 16px 16px 32px;
	display: flex;
	flex-direction: column;
	gap: 14px;
	max-width: 720px;
	/* Nuxt UI's neutral is slate, so its text and field rings read blue beside this shell. */
	--ui-text-dimmed: var(--text-muted);
	--ui-text-muted: var(--text-muted);
	--ui-text-toned: var(--text-secondary);
	--ui-text: var(--text-primary);
	--ui-text-highlighted: var(--text-primary);
	--ui-border: var(--border);
	--ui-border-muted: var(--border);
	--ui-border-accented: var(--border-strong);
}
.tabs {
	display: flex;
	gap: 4px;
	border-bottom: 0.5px solid var(--border);
	margin: -4px 0 2px;
}
.tab {
	position: relative;
	height: 34px;
	padding: 0 12px;
	border: none;
	background: none;
	font: inherit;
	color: var(--text-secondary);
	cursor: pointer;
}
.tab[data-state='active'] {
	color: var(--text-primary);
	font-weight: 500;
}
.tab[data-state='active']::after {
	content: '';
	position: absolute;
	left: 8px;
	right: 8px;
	bottom: -0.5px;
	height: 2px;
	border-radius: 1px;
	background: var(--text-primary);
}
.tab:focus-visible {
	outline: 2px solid var(--fill-accent);
	outline-offset: -2px;
	border-radius: 6px;
}
.pane {
	display: flex;
	flex-direction: column;
	gap: 14px;
	outline: none;
}
.explorer.lg .tab {
	height: 42px;
	font-size: 15px;
}
@media (hover: hover) {
	.tab:hover {
		color: var(--text-primary);
	}
}
.sh {
	font-size: 11px;
	color: var(--text-muted);
	padding: 0 4px;
	min-height: 28px;
	display: flex;
	align-items: center;
}
.ai-mode {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding-top: 4px;
}
.ai-mode-seg :deep(.op) {
	height: 34px;
	font-size: 13px;
}
.ai-mode-seg :deep(.op svg) {
	font-size: 16px;
}
.ai-mode-d {
	margin: 0;
	padding: 0 4px;
	font-size: 12px;
	line-height: 1.5;
	color: var(--text-muted);
}
.card {
	border: 0.5px solid var(--border);
	border-radius: 12px;
	background: var(--surface-2);
}
.card.pad {
	padding: 14px 16px;
}
.note {
	font-size: 12px;
	color: var(--text-muted);
	margin-top: 10px;
}
.demo {
	display: flex;
	align-items: center;
	gap: 10px;
	margin-top: 12px;
	flex-wrap: wrap;
	font-size: 11px;
	color: var(--text-muted);
}
.seg-demo {
	width: 180px;
}
.seg-row {
	width: 280px;
	flex: none;
}
.explorer.lg .sh {
	font-size: 12px;
	min-height: 38px;
}
.hpaths {
	padding: 12px 16px 14px;
	display: flex;
	flex-direction: column;
	gap: 10px;
}
.hd {
	font-size: 12px;
	color: var(--text-muted);
	margin-top: 2px;
}
.hlist {
	list-style: none;
	margin: 2px 0 0;
	padding: 0;
	display: flex;
	flex-direction: column;
	gap: 6px;
}
.hlist li {
	display: flex;
	align-items: center;
	gap: 12px;
}
.hp {
	flex: 1;
	min-width: 0;
	font-size: 13px;
	word-break: break-all;
}
.hadd {
	display: flex;
	align-items: center;
	gap: 8px;
}
.hadd :deep(.tf) {
	flex: 1;
	min-width: 0;
}
</style>
