import { computed, ref } from 'vue'
import { useStorage } from '@vueuse/core'
import { is_desktop } from '@/isDesktop'
import { check_base_url } from '@/services/ai/locality'
import { backend_url } from '@/services/cloud/client'
import { ai_preset, type AiPresetId } from '@/services/ai/presets'
import type { NameStyle } from '@/services/ai/naming'

export type AiSettings = {
	preset: AiPresetId
	base_url: string
	model: string
	name_style: NameStyle
}

export type AiConsents = {
	/** provider origins allowed to receive file names and note text */
	cloud: string[]
	/** provider origins allowed to receive images */
	images: string[]
	/** shared cloud workspaces whose members' files may go to a cloud provider */
	shared: string[]
}

const default_preset: AiPresetId = is_desktop ? 'ollama' : 'openrouter'

/**
 * Per-device provider settings. The key is not here: the desktop keeps it
 * in the OS credential store, the browser in sessionStorage.
 */
export const ai_settings = useStorage<AiSettings>(
	'pile_commander_ai_settings',
	{ preset: default_preset, base_url: ai_preset(default_preset).base_url, model: '', name_style: 'spaces' },
	undefined,
	{ mergeDefaults: true },
)

export const ai_consents = useStorage<AiConsents>(
	'pile_commander_ai_consents',
	{ cloud: [], images: [], shared: [] },
	undefined,
	{ mergeDefaults: true },
)

/**
 * What a provider + model did with images: `true` once a request with an
 * image succeeded, `false` once the provider plainly refused images
 * (`is_no_vision_error`). Anything else leaves it unknown.
 */
export const ai_vision = useStorage<Record<string, boolean>>('pile_commander_ai_vision', {})

function vision_key(base_url: string, model: string): string {
	let origin = base_url.trim()
	try {
		origin = new URL(origin).origin
	} catch {
		// an invalid address never gets this far; keep the raw text as the key
	}
	return `${origin} ${model.trim()}`
}

export function vision_support(base_url: string, model: string): boolean | null {
	return ai_vision.value[vision_key(base_url, model)] ?? null
}

export function record_vision(base_url: string, model: string, supported: boolean) {
	const key = vision_key(base_url, model)
	if (ai_vision.value[key] === supported) return
	ai_vision.value = { ...ai_vision.value, [key]: supported }
}

/**
 * Provider + model pairs that refused `reasoning_effort: "none"`, so a
 * request for a short answer no longer sends it there. Only a refusal is
 * kept; acceptance is the default.
 */
export const ai_reasoning_off_refused = useStorage<Record<string, true>>('pile_commander_ai_reasoning_off_refused', {})

export function reasoning_off_refused(base_url: string, model: string): boolean {
	return ai_reasoning_off_refused.value[vision_key(base_url, model)] === true
}

export function record_reasoning_off_refused(base_url: string, model: string) {
	const key = vision_key(base_url, model)
	if (ai_reasoning_off_refused.value[key]) return
	ai_reasoning_off_refused.value = { ...ai_reasoning_off_refused.value, [key]: true }
}

/**
 * The last "Test connection" result per provider + model, so the settings
 * still show it after a restart. A new or removed key forgets the results
 * for that address: they no longer say anything about it.
 */
export type AiConnectionCheck = { ok: boolean; text: string }

export const ai_connection_checks = useStorage<Record<string, AiConnectionCheck>>('pile_commander_ai_connection_checks', {})

export function connection_check(base_url: string, model: string): AiConnectionCheck | null {
	return ai_connection_checks.value[vision_key(base_url, model)] ?? null
}

export function record_connection_check(base_url: string, model: string, check: AiConnectionCheck | null) {
	const key = vision_key(base_url, model)
	const next = { ...ai_connection_checks.value }
	if (check) next[key] = check
	else if (key in next) delete next[key]
	else return
	ai_connection_checks.value = next
}

export function forget_connection_checks(base_url: string) {
	const prefix = vision_key(base_url, '')
	const next = Object.fromEntries(Object.entries(ai_connection_checks.value).filter(([key]) => !key.startsWith(prefix)))
	if (Object.keys(next).length === Object.keys(ai_connection_checks.value).length) return
	ai_connection_checks.value = next
}

/** The provider address of the settings' "Providers" form, checked */
export const ai_provider_check = computed(() => check_base_url(ai_settings.value.base_url, { web: !is_desktop }))

/** A provider address that passes the checks and a model to ask */
export const ai_provider_ready = computed(() => ai_provider_check.value.ok && ai_settings.value.model.trim() !== '')

/**
 * Where AI requests go: "Pile Commander AI" (the product's proxy, paid in
 * credits, the session instead of a key) or the person's own provider.
 * Nothing chosen yet: Pile Commander AI for a signed-in account that has no
 * provider of its own, the provider otherwise — a provider already set up
 * keeps working
 */
export type AiSource = 'pile' | 'provider'

/**
 * Pile Commander AI stays hidden until launch day, when the backend has the
 * provider key and the database its wallet: flip LAUNCHED. Until then the
 * provider is the only source, and VITE_PILE_AI_OPEN=true shows it in a
 * local build (pile-commander-product «Разработка/ИИ — кредиты»)
 */
const PILE_AI_LAUNCHED = false
export const PILE_AI_OPEN: boolean = PILE_AI_LAUNCHED || import.meta.env.VITE_PILE_AI_OPEN === 'true'

export const ai_source_choice = useStorage<AiSource | null>('pile_commander_ai_source', null)

/** Set by the cloud store: Pile Commander AI needs an account */
export const ai_signed_in = ref(false)

export const PILE_AI_MODEL = 'pile-commander'
export const pile_ai_url = `${backend_url.replace(/\/+$/, '')}/ai/v1`

export const ai_source = computed<AiSource>(() => {
	if (!PILE_AI_OPEN) return 'provider'
	return ai_source_choice.value ?? (ai_signed_in.value && !ai_provider_ready.value ? 'pile' : 'provider')
})

/** The address and model AI actions use now, and whether it is Pile Commander AI */
export const ai_connection = computed(() => ai_source.value === 'pile'
	? { base_url: pile_ai_url, model: PILE_AI_MODEL, pile: true }
	: { base_url: ai_settings.value.base_url, model: ai_settings.value.model, pile: false })

// our own backend is not a provider the browser could not reach (a local one is http)
export const ai_base_check = computed(() =>
	check_base_url(ai_connection.value.base_url, { web: !is_desktop && !ai_connection.value.pile }))

/** AI actions can run: signed in for Pile Commander AI, a provider and a model otherwise */
export const ai_ready = computed(() => ai_source.value === 'pile'
	? ai_signed_in.value && ai_base_check.value.ok
	: ai_provider_ready.value)

/**
 * AI actions show only where they can run and write: not in the demo, not
 * for a viewer, not before a provider is set up.
 */
export function ai_available(workspace: { type: string; can_write: boolean } | null | undefined): boolean {
	return !!workspace && ai_ready.value && workspace.type !== 'demo' && workspace.can_write
}
