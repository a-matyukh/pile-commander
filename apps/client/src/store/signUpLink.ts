import { watch } from 'vue'
import { sign_up_wish_of, without_sign_up, type SignUpWish } from '@/services/cloud/signUpLink'
import { explorer_navigation } from '@/store/explorer/navigation'

/**
 * The web app opened from the desktop's "create an account in the browser".
 * The account page opens as soon as the explorer has a place to open it from;
 * its form takes the wish and starts on sign-up. Someone already signed in
 * here sees their account instead
 */
let wish: SignUpWish | null = null

/** The sign-up asked for by the link, once: a later visit to the page starts on sign-in as usual */
export function take_sign_up_wish(): SignUpWish | null {
	const taken = wish
	wish = null
	return taken
}

function follow_sign_up_link(): void {
	wish = sign_up_wish_of(window.location.href)
	if (!wish) return
	// out of the address at once: a reload is not a second wish, and the email does not stay on screen
	window.history.replaceState(window.history.state, '', without_sign_up(window.location.href))
	const stop = watch(
		() => explorer_navigation.location !== null,
		(ready) => {
			if (!ready) return
			queueMicrotask(() => stop())
			void explorer_navigation.open_page('account')
		},
		{ immediate: true },
	)
}

if (typeof window !== 'undefined') follow_sign_up_link()
