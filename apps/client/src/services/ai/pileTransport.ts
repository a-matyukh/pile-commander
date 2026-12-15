import { t } from '@/i18n'
import { require_supabase } from '@/services/cloud/client'
import { AiError, type AiTransport } from './types'
import { fetch_transport } from './webTransport'

/**
 * Pile Commander AI: the product's proxy (/ai/v1 on the backend), reached
 * from the page on the web and on the desktop alike, with the session as
 * the bearer. There is no key to keep: the backend holds the provider's
 */
async function session_token(): Promise<string | null> {
	try {
		const { data } = await require_supabase().auth.getSession()
		return data.session?.access_token ?? null
	} catch {
		return null
	}
}

export const pile_transport: AiTransport = {
	// our own backend, not a provider: http is fine when it runs on this computer
	...fetch_transport(() => session_token(), { web: false }),

	async has_key() {
		return (await session_token()) !== null
	},

	async set_key() {
		throw new AiError({ kind: 'invalid_input', status: null, message: t('ai_errors.pile_no_key') })
	},

	async delete_key() {},
}
