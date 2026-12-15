import { t } from '@/i18n'

/** Matches Auth `password_min_length`. Sign-in does not enforce this. */
export const SIGN_UP_PASSWORD_MIN = 8

/** Auth's error codes the app has its own sentence for (the server's text is English only) */
const AUTH_CODES: Record<string, string> = {
	invalid_credentials: 'auth_errors.invalid_credentials',
	email_not_confirmed: 'auth_errors.email_not_confirmed',
	user_already_exists: 'auth_errors.user_exists',
	email_exists: 'auth_errors.user_exists',
	over_request_rate_limit: 'auth_errors.rate_limit',
	over_email_send_rate_limit: 'auth_errors.rate_limit',
	over_sms_send_rate_limit: 'auth_errors.rate_limit',
	same_password: 'auth_errors.same_password',
	email_address_invalid: 'auth_errors.invalid_email',
	signup_disabled: 'auth_errors.signup_disabled',
}

/**
 * What a person reads for an Auth failure: the app's sentence for a code it
 * knows, otherwise the server's own message (or `fallback`)
 */
export function auth_error_message(error: unknown, fallback?: string): string {
	const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined
	if (typeof code === 'string' && AUTH_CODES[code]) return t(AUTH_CODES[code]!)
	return error_message(error) ?? fallback ?? ''
}

/**
 * Signup copy for a weak password. Length and breach checks are the only
 * reasons we rewrite; anything else stays the server's own message.
 */
export function sign_up_error_message(
	error: unknown,
	fallback = t('cloud_errors.sign_up_failed'),
): string {
	const reasons = weak_password_reasons(error)
	if (reasons) {
		const parts: string[] = []
		if (reasons.includes('length')) parts.push(t('cloud_errors.password_short'))
		if (reasons.includes('pwned')) parts.push(t('cloud_errors.password_pwned'))
		if (parts.length > 0) return parts.join(' ')
	}
	const message = error_message(error)
	if (message && /captcha_(required|failed)/.test(message)) return t('cloud_errors.captcha')
	return auth_error_message(error, fallback)
}

function error_message(error: unknown): string | null {
	if (!error || typeof error !== 'object') return null
	const message = (error as { message?: unknown }).message
	return typeof message === 'string' && message ? message : null
}

function weak_password_reasons(error: unknown): readonly string[] | null {
	if (!error || typeof error !== 'object') return null
	const value = error as { code?: unknown; reasons?: unknown }
	if (value.code !== 'weak_password' || !Array.isArray(value.reasons)) return null
	return value.reasons.filter((reason): reason is string => typeof reason === 'string')
}
