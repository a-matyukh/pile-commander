<script setup lang="ts">
import { computed, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { watchDebounced } from '@vueuse/core'
import { invoke } from '@tauri-apps/api/core'
import { t } from '@/i18n'
import { is_desktop } from '@/isDesktop'
import { agent_access, set_agent_access } from '@/store/agentAccess'
import { ai_provider_check, ai_settings, connection_check, forget_connection_checks, record_connection_check } from '@/store/ai'
import { provider_transport } from '@/services/ai/client'
import { explain_ai_error } from '@/services/ai/errors'
import { may_carry_key } from '@/services/ai/locality'
import { NAME_STYLES, type NameStyle } from '@/services/ai/naming'
import { agent_command, agent_config, claude_code_command, connects_by_command, MCP_AGENTS, mcp_config_path, mcp_platform, type McpAgent, type McpCommand } from '@/services/mcp/connect'
import { AI_PRESETS, ai_preset, model_label, preset_for_url, type AiPresetId } from '@/services/ai/presets'
import Button from '@/ui/kit/Button.vue'
import DropMenu from '@/ui/kit/DropMenu.vue'
import IconButton from '@/ui/kit/IconButton.vue'
import MenuItem from '@/ui/kit/MenuItem.vue'
import Segmented from '@/ui/kit/Segmented.vue'
import Select from '@/ui/kit/Select.vue'
import Switch from '@/ui/kit/Switch.vue'
import TextField from '@/ui/kit/TextField.vue'
import AiReachBadge from './AiReachBadge.vue'
import { AGENT_LOGO } from './agentLogos'

/**
 * `bare`: inside the explorer's settings page, which gives the cards and the
 * "AI" tab. No own heading or frame, and the captions follow the interface
 * language. `part` renders one group into the page's own card. Without `bare`
 * (the old window) both groups stay here, in English.
 */
const props = withDefaults(defineProps<{
	bare?: boolean
	part?: 'providers' | 'mcp'
}>(), { bare: false })

const show_providers = computed(() => props.part !== 'mcp')
const show_mcp = computed(() => props.part !== 'providers' && is_desktop)

/** The interface language in `bare`, the old English text otherwise */
function caption(key: string, english: string, params?: Record<string, string | number>): string {
	return props.bare ? t(`ai_settings.${key}`, params) : english
}

const transport = provider_transport()

const preset_options = computed(() => AI_PRESETS
	.filter(preset => is_desktop || !preset.desktop_only)
	.map(preset => ({
		label: caption(`presets.${preset.id}`, preset.label),
		value: preset.id,
	})))

const name_style_options = computed(() => NAME_STYLES.map(style => ({
	value: style.value,
	label: caption(`styles.${style.value}`, style.label),
})))

const model_text = computed({
	get: () => ai_settings.value.model,
	set: (value: string) => set_model(value),
})

const base_url_text = computed({
	get: () => ai_settings.value.base_url,
	set: (value: string) => set_base_url(value),
})

const preset = computed(() => ai_preset(ai_settings.value.preset))
const key_hint = computed(() => preset.value.key_hint
	? caption(`key_hints.${preset.value.id}`, preset.value.key_hint)
	: undefined)
const key_allowed = computed(() => ai_provider_check.value.ok && may_carry_key(ai_provider_check.value.url))

const key_input = ref('')
const has_key = ref(false)
const key_busy = ref(false)
const key_error = ref<string | null>(null)

const models = ref<string[]>([])
// Shown by name (`deepseek-v3`, not `accounts/fireworks/models/deepseek-v3`);
// the saved model stays listed before the provider has been asked.
const model_items = computed(() => {
	const ids = models.value.includes(ai_settings.value.model) || !ai_settings.value.model
		? models.value
		: [ai_settings.value.model, ...models.value]
	return ids.map(id => ({ label: model_label(id), value: id }))
})
const testing = ref(false)
/** The last check of this address + model, kept across restarts */
const test_result = computed(() => connection_check(ai_settings.value.base_url, ai_settings.value.model))
/**
 * The setup as numbered steps, each with how it stands. Provider, address
 * and model are needed; the key and the test are optional (a model on
 * this computer needs no key). The first needed step not done is current.
 */
type StepState = 'done' | 'current' | 'todo' | 'optional' | 'error'
const step_states = computed<Record<'provider' | 'address' | 'key' | 'test' | 'model', StepState>>(() => {
	const address_ok = ai_provider_check.value.ok
	const model_ok = !!ai_settings.value.model.trim()
	const needed: [string, boolean][] = [['provider', !!ai_settings.value.preset], ['address', address_ok], ['model', model_ok]]
	const current = needed.find(([, done]) => !done)?.[0]
	const state_of = (id: string, done: boolean): StepState => (done ? 'done' : id === current ? 'current' : 'todo')
	return {
		provider: state_of('provider', !!ai_settings.value.preset),
		address: ai_settings.value.base_url && !address_ok ? 'error' : state_of('address', address_ok),
		key: has_key.value ? 'done' : key_error.value ? 'error' : 'optional',
		test: test_result.value ? (test_result.value.ok ? 'done' : 'error') : 'optional',
		model: state_of('model', model_ok),
	}
})
const agent_busy = ref(false)
const agent_error = ref<string | null>(null)
const is_dev = import.meta.env.DEV

/** The agent the steps are shown for, and what is copied for it */
const agent = ref<McpAgent>('claude_code')
const AGENT_LOGOS: Record<McpAgent, string> = {
	claude_code: AGENT_LOGO.claude,
	claude_desktop: AGENT_LOGO.claude,
	codex: AGENT_LOGO.openai,
	cursor: AGENT_LOGO.cursor,
	antigravity: AGENT_LOGO.antigravity,
}
const agent_options = computed(() => MCP_AGENTS.map(id => ({ value: id, label: t(`ai_settings.agents.${id}`), icon: AGENT_LOGOS[id] })))
const platform = mcp_platform(navigator.userAgent)
/** The command that starts the MCP pipe: this app's binary, or the dev script */
const server_command = ref<McpCommand | null>(null)
const copied = ref<'command' | 'config' | 'prompt' | null>(null)
let copied_timer: ReturnType<typeof setTimeout> | undefined

async function load_server_command(): Promise<McpCommand> {
	if (server_command.value) return server_command.value
	server_command.value = is_dev
		? { command: 'bun', args: [__MCP_STDIO_PATH__] }
		: { command: await invoke<string>('mcp_current_exe'), args: ['mcp'] }
	return server_command.value
}

if (show_mcp.value) void load_server_command().catch(error => console.error('[mcp] current exe', error))

const config_path = computed(() => agent.value === 'claude_code' ? '' : mcp_config_path(agent.value, platform))
const by_command = computed(() => connects_by_command(agent.value))

/**
 * The text for the agent: run the command, or add the block to its config
 * file. Codex is asked for the file: its app may have no `codex` on the PATH
 */
function agent_prompt(command: McpCommand): string {
	if (agent.value === 'claude_code') return t('ai_settings.prompt_claude_code', { command: claude_code_command(command) })
	return t('ai_settings.prompt_config', {
		agent: t(`ai_settings.agents.${agent.value}`),
		path: config_path.value,
		config: agent_config(agent.value, command),
	})
}

/** Copying is the moment the person means to connect: access goes on with it */
async function copy(kind: 'command' | 'config' | 'prompt') {
	try {
		const command = await load_server_command()
		const current = agent.value
		const text = kind === 'command'
			? agent_command(connects_by_command(current) ? current : 'claude_code', command)
			: kind === 'config' && current !== 'claude_code' ? agent_config(current, command) : agent_prompt(command)
		await navigator.clipboard.writeText(text)
		copied.value = kind
		clearTimeout(copied_timer)
		copied_timer = setTimeout(() => {
			copied.value = null
		}, 2000)
		if (!agent_access.value && !agent_busy.value) void on_agent_access(true)
	} catch (error) {
		console.error('[mcp] copy', error)
	}
}

const agent_on = computed({
	get: () => agent_access.value,
	set: (enabled: boolean) => {
		if (agent_busy.value || enabled === agent_access.value) return
		void on_agent_access(enabled)
	},
})

async function on_agent_access(enabled: boolean) {
	agent_busy.value = true
	agent_error.value = null
	try {
		await set_agent_access(enabled)
	} catch (error) {
		const text = error instanceof Error ? error.message : String(error)
		agent_error.value = text === 'other_instance' ? t('settings.ai.agent_access_busy') : text
	} finally {
		agent_busy.value = false
	}
}

function select_preset(id: AiPresetId) {
	const next = ai_preset(id)
	ai_settings.value = {
		...ai_settings.value,
		preset: id,
		base_url: id === 'custom' ? ai_settings.value.base_url : next.base_url,
		model: id === ai_settings.value.preset ? ai_settings.value.model : '',
	}
}

function set_base_url(value: string) {
	ai_settings.value = { ...ai_settings.value, base_url: value, preset: preset_for_url(value, { web: !is_desktop }) }
}

function set_model(value: string | undefined) {
	ai_settings.value = { ...ai_settings.value, model: (value ?? '').trim() }
}

function set_name_style(value: NameStyle) {
	ai_settings.value = { ...ai_settings.value, name_style: value }
}

async function refresh_key_status() {
	key_error.value = null
	if (!key_allowed.value) {
		has_key.value = false
		return
	}
	try {
		has_key.value = await transport.has_key(ai_settings.value.base_url)
	} catch (error) {
		has_key.value = false
		key_error.value = explain_ai_error(error, { base_url: ai_settings.value.base_url, operation: 'models' })
	}
}

async function save_key() {
	if (!key_input.value.trim()) return
	key_busy.value = true
	key_error.value = null
	try {
		await transport.set_key(ai_settings.value.base_url, key_input.value)
		key_input.value = ''
		has_key.value = true
		forget_connection_checks(ai_settings.value.base_url)
	} catch (error) {
		key_error.value = explain_ai_error(error, { base_url: ai_settings.value.base_url, operation: 'models' })
	} finally {
		key_busy.value = false
	}
}

async function remove_key() {
	if (key_busy.value) return
	key_busy.value = true
	key_error.value = null
	try {
		await transport.delete_key(ai_settings.value.base_url)
		has_key.value = false
		forget_connection_checks(ai_settings.value.base_url)
	} catch (error) {
		key_error.value = explain_ai_error(error, { base_url: ai_settings.value.base_url, operation: 'models' })
	} finally {
		key_busy.value = false
	}
}

async function test_connection() {
	if (!ai_provider_check.value.ok) return
	testing.value = true
	const base_url = ai_settings.value.base_url
	record_connection_check(base_url, ai_settings.value.model, null)
	try {
		const ids = await transport.list_models(base_url)
		models.value = ids
		const model = ai_settings.value.model
		if (!model && ids.length === 1) set_model(ids[0])
		const missing = model && ids.length && !ids.includes(model)
		record_connection_check(base_url, ai_settings.value.model, {
			ok: !missing,
			text: missing
				? caption('test_missing', `Connected, but “${model_label(model)}” isn't among the ${ids.length} models of this provider.`, { model: model_label(model), n: ids.length })
				: caption('test_ok', `Connected: ${ids.length} ${ids.length === 1 ? 'model' : 'models'} available.`, { n: ids.length }),
		})
	} catch (error) {
		record_connection_check(base_url, ai_settings.value.model, {
			ok: false,
			text: explain_ai_error(error, {
				base_url,
				model: ai_settings.value.model,
				operation: 'models',
				has_key: has_key.value,
				web: !is_desktop,
			}),
		})
	} finally {
		testing.value = false
	}
}

if (props.part !== 'mcp') {
	watchDebounced(
		() => ai_settings.value.base_url,
		() => {
			models.value = []
			void refresh_key_status()
		},
		{ debounce: 400, immediate: true },
	)
}
</script>

<template>
	<div class="ai-settings" :class="{ split: !part }">
		<div v-if="show_providers" class="group">
			<h3 v-if="!part" class="hd">
				<Icon icon="tabler:sparkles" />
				{{ caption('group_providers', 'Providers') }}
			</h3>

			<div class="box" :class="{ frame: !part }">
				<p class="note">
					{{ bare
						? t('ai_settings.intro')
						: 'Suggest names and summarize boards with a model you choose. Results are plain files and names; nothing changes without your OK.' }}
				</p>

				<div class="fld step">
					<span class="mark" :class="`mark--${step_states.provider}`" aria-hidden="true">
						<Icon v-if="step_states.provider === 'done'" icon="tabler:check" />
						<Icon v-else-if="step_states.provider === 'error'" icon="tabler:exclamation-mark" />
						<template v-else>1</template>
					</span>
					<span class="lb">{{ caption('provider', 'Provider') }}</span>
					<div class="line">
						<div class="grow">
							<Select
								:model-value="ai_settings.preset"
								:options="preset_options"
								@update:model-value="select_preset"
							/>
						</div>
						<AiReachBadge
							v-if="ai_provider_check.ok"
							:reach="ai_provider_check.reach"
							:label="bare ? t(`ai_settings.reach.${ai_provider_check.reach}`) : undefined"
						/>
					</div>
				</div>

				<div class="fld step">
					<span class="mark" :class="`mark--${step_states.address}`" aria-hidden="true">
						<Icon v-if="step_states.address === 'done'" icon="tabler:check" />
						<Icon v-else-if="step_states.address === 'error'" icon="tabler:exclamation-mark" />
						<template v-else>2</template>
					</span>
					<span class="lb">{{ caption('address', 'Address') }}</span>
					<TextField
						v-model="base_url_text"
						placeholder="https://…/v1"
						autocomplete="off"
						:invalid="!!ai_settings.base_url && !ai_provider_check.ok"
					/>
					<p v-if="ai_settings.base_url && !ai_provider_check.ok" class="err">{{ ai_provider_check.message }}</p>
				</div>

				<div class="fld step">
					<span class="mark" :class="`mark--${step_states.key}`" aria-hidden="true">
						<Icon v-if="step_states.key === 'done'" icon="tabler:check" />
						<Icon v-else-if="step_states.key === 'error'" icon="tabler:exclamation-mark" />
						<template v-else>3</template>
					</span>
					<span class="lb">
						{{ caption('key', 'API key') }}
						<span class="aside">{{ has_key ? caption('key_saved', 'Saved') : caption('key_optional', 'Optional') }}</span>
					</span>
					<div class="line">
						<TextField
							v-model="key_input"
							type="password"
							:placeholder="has_key ? '••••••••' : 'sk-…'"
							autocomplete="off"
							:disabled="!key_allowed || key_busy"
							@keydown.enter.prevent="save_key"
						/>
						<Button
							:disabled="!key_allowed || !key_input.trim()"
							:loading="key_busy"
							@click="save_key"
						>
							{{ caption('key_save', 'Save') }}
						</Button>
						<IconButton
							v-if="has_key"
							icon="tabler:trash"
							:aria-label="caption('key_remove', 'Remove the key')"
							:disabled="key_busy"
							@click="remove_key"
						/>
					</div>
					<p v-if="key_error" class="err">{{ key_error }}</p>
					<p v-else-if="!key_allowed && ai_provider_check.ok" class="note">
						{{ caption('key_plain_http', 'A key is never sent over plain http on the network.') }}
					</p>
					<p v-else-if="key_hint" class="note">{{ key_hint }}</p>
					<p v-if="!is_desktop" class="note">
						{{ caption('key_tab_only', 'In the browser the key is kept for this tab only and never stored.') }}
					</p>
				</div>

				<div class="fld step">
					<span class="mark" :class="`mark--${step_states.test}`" aria-hidden="true">
						<Icon v-if="step_states.test === 'done'" icon="tabler:check" />
						<Icon v-else-if="step_states.test === 'error'" icon="tabler:exclamation-mark" />
						<template v-else>4</template>
					</span>
					<Button
						icon="tabler:plug"
						:loading="testing"
						:disabled="!ai_provider_check.ok"
						@click="test_connection"
					>
						{{ caption('test_button', 'Test connection') }}
					</Button>
					<p v-if="test_result" class="note" :class="test_result.ok ? 'ok' : 'err'">{{ test_result.text }}</p>
				</div>

				<div class="fld step step--last">
					<span class="mark" :class="`mark--${step_states.model}`" aria-hidden="true">
						<Icon v-if="step_states.model === 'done'" icon="tabler:check" />
						<Icon v-else-if="step_states.model === 'error'" icon="tabler:exclamation-mark" />
						<template v-else>5</template>
					</span>
					<span class="lb">{{ caption('model', 'Model') }}</span>
					<!-- No model yet: the one field left is marked, calmly -->
					<div class="combo" :class="{ 'combo--missing': !ai_settings.model.trim() }">
						<TextField
							v-model="model_text"
							:placeholder="caption('model_placeholder', 'e.g. gemma3 or openai/gpt-4o-mini')"
							autocomplete="off"
						/>
						<DropMenu align="end" :width="280">
							<template #trigger>
								<button type="button" class="pick" :aria-label="caption('model_pick', 'Pick from the list')">
									<Icon icon="tabler:selector" />
								</button>
							</template>
							<MenuItem
								v-if="!model_items.length"
								disabled
								:label="caption('model_test_first', 'Test the connection to see models')"
							/>
							<MenuItem
								v-for="item in model_items"
								:key="item.value"
								:label="item.label"
								:checked="item.value === ai_settings.model"
								@select="set_model(item.value)"
							/>
						</DropMenu>
					</div>
					<p v-if="!ai_settings.model.trim()" class="note note--missing">
						{{ caption('model_missing', 'Pick a model: AI actions appear once it is set.') }}
					</p>
				</div>

				<div class="fld">
					<span class="lb">{{ caption('names', 'Suggested names') }}</span>
					<Select
						:model-value="ai_settings.name_style"
						:options="name_style_options"
						@update:model-value="set_name_style"
					/>
				</div>
			</div>
		</div>

		<div v-if="show_mcp" class="group">
			<h3 v-if="!part" class="hd">
				<Icon icon="tabler:server" />
				{{ caption('group_mcp', 'MCP server') }}
			</h3>

			<div class="box" :class="{ frame: !part }">
				<p class="note">{{ t('ai_settings.agent_intro') }}</p>

				<div class="fld step">
					<span class="mark" :class="agent_access ? 'mark--done' : 'mark--current'" aria-hidden="true">
						<Icon v-if="agent_access" icon="tabler:check" />
						<template v-else>1</template>
					</span>
					<div class="switch-row" :class="{ busy: agent_busy }">
						<div>
							<p class="title">{{ caption('agent_access', 'Agent access') }}</p>
							<p class="note">{{ caption('agent_access_d', 'Local agents on this computer can reach the app while it is open') }}</p>
							<p v-if="agent_error" class="err">{{ agent_error }}</p>
						</div>
						<Switch v-model="agent_on" :aria-label="caption('agent_access', 'Agent access')" />
					</div>
				</div>

				<div class="fld step">
					<span class="mark mark--todo" aria-hidden="true">2</span>
					<span class="lb">{{ t('ai_settings.agent_pick') }}</span>
					<Segmented v-model="agent" :options="agent_options" />
					<!-- Two ways, plainly apart: by hand (terminal or file), or the agent does it -->
					<div class="ways">
						<div class="way">
							<p class="way-hd">
								<Icon :icon="by_command ? 'tabler:terminal-2' : 'tabler:file-code'" />
								{{ by_command ? t('ai_settings.way_terminal') : t('ai_settings.way_file') }}
							</p>
							<p class="note">{{ t(`ai_settings.agent_${agent}`, { path: config_path }) }}</p>
							<code v-if="(agent === 'claude_code' || agent === 'codex') && server_command" class="snippet">{{ agent_command(agent, server_command) }}</code>
							<Button v-if="by_command" icon="tabler:copy" @click="copy('command')">
								{{ copied === 'command' ? t('ai_settings.mcp_copied') : t('ai_settings.copy_command') }}
							</Button>
							<Button v-else icon="tabler:copy" @click="copy('config')">
								{{ copied === 'config' ? t('ai_settings.mcp_copied') : t('ai_settings.copy_config') }}
							</Button>
						</div>
						<template v-if="agent !== 'claude_desktop'">
							<div class="or" role="separator">{{ t('ai_settings.or') }}</div>
							<div class="way">
								<p class="way-hd">
									<Icon icon="tabler:message-2" />
									{{ t('ai_settings.way_prompt') }}
								</p>
								<p class="note">{{ t('ai_settings.prompt_d', { agent: t(`ai_settings.agents.${agent}`) }) }}</p>
								<Button icon="tabler:copy" @click="copy('prompt')">
									{{ copied === 'prompt' ? t('ai_settings.mcp_copied') : t('ai_settings.copy_prompt') }}
								</Button>
							</div>
						</template>
					</div>
				</div>

				<div class="fld step step--last">
					<span class="mark mark--todo" aria-hidden="true">3</span>
					<span class="lb">{{ t('ai_settings.agent_check') }}</span>
					<p class="note">{{ t('ai_settings.agent_check_d', { agent: t(`ai_settings.agents.${agent}`) }) }}</p>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped>
.split {
	display: flex;
	flex-direction: column;
	gap: 12px;
}
.split .group {
	display: flex;
	flex-direction: column;
	gap: 8px;
}
.hd {
	display: flex;
	align-items: center;
	gap: 6px;
	margin: 0;
	font-size: 11px;
	font-weight: 500;
	letter-spacing: .04em;
	text-transform: uppercase;
	color: var(--text-muted);
}
.hd :deep(svg) {
	font-size: 14px;
}
.box {
	display: flex;
	flex-direction: column;
	gap: 14px;
	padding: 14px 16px;
}
.box.frame {
	border: 0.5px solid var(--border);
	border-radius: 12px;
	background: var(--surface-2);
}
.fld {
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: 6px;
}
/* Setup steps: a numbered mark left of each field, a line down to the next */
.step {
	position: relative;
	padding-left: 34px;
}
.step:not(.step--last)::before {
	content: '';
	position: absolute;
	top: 26px;
	bottom: -12px;
	left: 10.5px;
	width: 1px;
	background: var(--border);
}
.mark {
	position: absolute;
	top: 0;
	left: 0;
	display: grid;
	place-items: center;
	width: 22px;
	height: 22px;
	box-sizing: border-box;
	border-radius: 50%;
	border: 1px solid var(--border-strong);
	background: var(--surface-1, white);
	font-size: 11px;
	font-weight: 600;
	color: var(--text-muted);
}
.mark :deep(svg) {
	font-size: 13px;
}
.mark--done {
	border-color: rgb(34 197 94);
	background: rgb(34 197 94);
	color: white;
}
.mark--current {
	border-color: rgb(245 158 11);
	background: rgb(255 247 237);
	color: rgb(180 83 9);
	box-shadow: 0 0 0 3px rgb(245 158 11 / 0.15);
}
.mark--optional {
	border-style: dashed;
}
.mark--error {
	border-color: var(--text-danger);
	background: var(--text-danger);
	color: white;
}
.fld :deep(.btn) {
	align-self: flex-start;
}
.lb {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 8px;
	width: 100%;
}
.aside {
	font-size: 12px;
	color: var(--text-muted);
}
.note,
.err {
	margin: 0;
	font-size: 12px;
	line-height: 1.5;
	color: var(--text-muted);
}
.err {
	color: var(--text-danger);
}
.ok {
	color: var(--text-success);
}
.line {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
}
.grow {
	flex: 1;
	min-width: 0;
}
.line :deep(.tf) {
	flex: 1;
	min-width: 0;
}
.combo {
	display: flex;
	width: 100%;
	align-items: center;
}
.combo :deep(.tf) {
	flex: 1;
	min-width: 0;
	border-top-right-radius: 0;
	border-bottom-right-radius: 0;
}
.pick {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 32px;
	height: 34px;
	flex: none;
	border: 0.5px solid var(--border-strong);
	border-left: none;
	border-radius: 0 7px 7px 0;
	background: var(--surface-2);
	color: var(--text-muted);
	cursor: pointer;
}
.combo--missing :deep(.tf),
.combo--missing .pick {
	border-color: rgb(245 158 11 / 0.6);
	background: rgb(255 247 237);
}
.combo--missing :deep(.tf) {
	box-shadow: 0 0 0 3px rgb(245 158 11 / 0.12);
}
.note--missing {
	color: rgb(180 83 9);
}
.pick :deep(svg) {
	font-size: 15px;
}
.switch-row {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 16px;
}
.switch-row.busy {
	opacity: .45;
	pointer-events: none;
}
.title {
	margin: 0;
}
.switch-row > div {
	min-width: 0;
}
.ways {
	display: flex;
	flex-direction: column;
	gap: 8px;
	margin-top: 2px;
}
.way {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 8px;
	padding: 12px 14px;
	border: 0.5px solid var(--border);
	border-radius: 10px;
	background: var(--surface-1, white);
}
.way .snippet {
	align-self: stretch;
}
.way-hd {
	display: flex;
	align-items: center;
	gap: 6px;
	margin: 0;
	font-weight: 500;
	color: var(--text-primary);
}
.way-hd :deep(svg) {
	font-size: 16px;
	color: var(--text-secondary);
}
.or {
	display: flex;
	align-items: center;
	gap: 10px;
	font-size: 11px;
	letter-spacing: .04em;
	text-transform: uppercase;
	color: var(--text-muted);
}
.or::before,
.or::after {
	content: '';
	flex: 1;
	height: 1px;
	background: var(--border);
}
.snippet {
	display: block;
	padding: 8px 10px;
	border-radius: 7px;
	background: var(--surface-0);
	font-family: var(--font-mono);
	font-size: 12px;
	line-height: 1.5;
	color: var(--text-primary);
	word-break: break-all;
	user-select: text;
}
.explorer.lg .pick {
	height: 42px;
}
.explorer.lg .note,
.explorer.lg .err,
.explorer.lg .aside {
	font-size: 13px;
}
</style>
