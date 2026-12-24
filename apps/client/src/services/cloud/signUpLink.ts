/**
 * The desktop's "create an account in the browser" link: `?sign_up#email=…`.
 * It opens the web app on the sign-up form with the address already typed.
 * The email travels in the fragment, which a browser never sends to a server
 */

const PARAM = 'sign_up'
/** The longest address mail can have: anything past it is not one */
const EMAIL_MAX = 254

export type SignUpWish = { email: string }

export function sign_up_link(base: string, email: string): string {
	const typed = email.trim()
	return `${base.replace(/\/$/, '')}/?${PARAM}${typed ? `#email=${encodeURIComponent(typed)}` : ''}`
}

/** What an address asks for; null when it is not a sign-up link */
export function sign_up_wish_of(href: string): SignUpWish | null {
	const url = new URL(href)
	if (!url.searchParams.has(PARAM)) return null
	const email = (new URLSearchParams(url.hash.slice(1)).get('email') ?? '').trim()
	return { email: email.length <= EMAIL_MAX ? email : '' }
}

/** The address without the wish, everything else as it was */
export function without_sign_up(href: string): string {
	const url = new URL(href)
	url.searchParams.delete(PARAM)
	const fragment = new URLSearchParams(url.hash.slice(1))
	if (fragment.has('email')) {
		fragment.delete('email')
		url.hash = fragment.toString()
	}
	return `${url.pathname}${url.search}${url.hash}`
}
