import { t } from '@/i18n'
import { AiError } from './types'
import { ai_reach } from './locality'
import { preset_for_url } from './presets'

const IMAGE_WORDS = /\b(image|images|image_url|image input|vision|multimodal|multi-modal)\b/i
const REFUSAL_WORDS = /(not support|unsupported|doesn't support|does not support|only supported|not accept|doesn't accept|does not accept|no endpoints found|cannot process|can't process)/i

/**
 * True only for an answer that plainly says the model takes no images: a
 * client error (4xx, not auth or rate limit) whose text names both images
 * and a refusal. A timeout, a network failure, 429, 5xx or any other text is
 * not proof, so the model is not marked.
 */
export function is_no_vision_error(error: unknown): boolean {
	if (!(error instanceof AiError)) return false
	const client_error = error.kind === 'bad_request'
		|| (error.kind === 'not_found' && error.status === 404)
		|| (error.kind === 'http' && error.status !== null && error.status >= 400 && error.status < 500)
	if (!client_error) return false
	return IMAGE_WORDS.test(error.message) && REFUSAL_WORDS.test(error.message)
}

/**
 * A 400 about the `reasoning_effort` field itself: the model takes no such
 * parameter (OpenAI's non-reasoning models) or not the value `none`.
 */
export function is_reasoning_off_refusal(error: unknown): boolean {
	return error instanceof AiError
		&& (error.kind === 'bad_request' || (error.kind === 'http' && error.status === 422))
		&& /reasoning/i.test(error.message)
}

/** A provider message that talks about images being refused, whatever the status. */
function mentions_image_refusal(message: string): boolean {
	return IMAGE_WORDS.test(message) && REFUSAL_WORDS.test(message)
}

export type AiErrorContext = {
	base_url: string
	model?: string
	/** listing models (Test connection) or a chat request */
	operation: 'models' | 'chat'
	has_key?: boolean
	web?: boolean
	/** the request went to Pile Commander AI, the product's own proxy */
	pile?: boolean
}

function host_of(base_url: string): string {
	try {
		return new URL(base_url).host
	} catch {
		return base_url
	}
}

function with_detail(text: string, detail: string): string {
	const trimmed = detail.trim()
	return trimmed ? `${text} (${trimmed})` : text
}

export function is_abort_error(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'AbortError'
}

/** One sentence the settings panel and the previews can show as is, in the interface language. */
export function explain_ai_error(error: unknown, context: AiErrorContext): string {
	if (!(error instanceof AiError)) {
		return error instanceof Error ? error.message : String(error)
	}
	const preset = preset_for_url(context.base_url)
	const host = host_of(context.base_url)
	let reach: ReturnType<typeof ai_reach> | null = null
	try {
		reach = ai_reach(new URL(context.base_url))
	} catch {
		reach = null
	}
	const model = context.model

	if (mentions_image_refusal(error.message)) {
		return model ? t('ai_errors.no_images_model', { model }) : t('ai_errors.no_images')
	}
	if (context.pile && error.kind === 'unauthorized') return t('ai_errors.session_ended')

	switch (error.kind) {
		case 'no_credits':
			return /free_cap/.test(error.message) ? t('ai_errors.free_cap') : t('ai_errors.no_credits')
		case 'connect':
			if (preset === 'ollama') return t('ai_errors.ollama_off')
			if (preset === 'lmstudio') return t('ai_errors.lmstudio_off')
			if (reach === 'local') return t('ai_errors.local_nothing', { host })
			if (reach === 'network') return t('ai_errors.network_server', { host })
			return t('ai_errors.cloud_unreachable', { host })
		case 'certificate':
			return reach === 'network' ? t('ai_errors.cert_network') : t('ai_errors.cert_untrusted', { host })
		case 'timeout':
			return reach === 'cloud' ? t('ai_errors.timeout_cloud', { host }) : t('ai_errors.timeout_local')
		case 'network':
			if (context.web) return t('ai_errors.network_web', { host })
			return with_detail(t('ai_errors.network', { host }), error.message)
		case 'unauthorized':
			return context.has_key === false ? t('ai_errors.need_key') : t('ai_errors.key_rejected')
		case 'not_found':
			if (context.operation === 'models') return t('ai_errors.not_openai')
			if (preset === 'ollama' && model) return t('ai_errors.ollama_missing', { model })
			return with_detail(model ? t('ai_errors.unknown_model', { model }) : t('ai_errors.unknown_model_any'), error.message)
		case 'rate_limited':
			return with_detail(t('ai_errors.rate_limited'), error.message)
		case 'keyring':
			return t('ai_errors.keyring')
		case 'keyring_denied':
			return t('ai_errors.keyring_denied')
		case 'address_denied':
			return t('ai_errors.address_denied', { host })
		case 'invalid_url':
		case 'invalid_input':
			return error.message
		case 'bad_request':
		case 'provider':
			return error.message || t('ai_errors.refused')
		case 'http':
			return with_detail(error.status ? t('ai_errors.http_status', { status: error.status }) : t('ai_errors.http'), error.message)
	}
}
