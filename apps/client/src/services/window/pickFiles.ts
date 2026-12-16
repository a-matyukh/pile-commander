/**
 * The browser's file chooser, opened from code (the desktop app has the
 * system dialog instead).
 *
 * The input is put in the page, out of sight, for as long as the chooser is
 * open. iOS Safari can drop an input that is not in the document while the
 * photo library prepares a picture (a HEIC is turned into a JPEG), and then
 * `change` never comes: the person picks a photo and nothing happens. A file
 * from Files is quick enough to slip through, which hid it.
 *
 * A cancel is told by the `cancel` event. Only where the browser has none,
 * focus coming back stands for it, after a wait: on a phone focus returns
 * before a photo is ready, so this is never used where `cancel` exists.
 */

export type PickFilesOptions = {
	accept?: string
	multiple?: boolean
}

/** How long after focus comes back an input with no files counts as cancelled (old browsers only) */
const FOCUS_CANCEL_WAIT_MS = 3_000

export function pick_files(options: PickFilesOptions = {}): Promise<File[]> {
	return new Promise((resolve) => {
		const input = document.createElement('input')
		input.type = 'file'
		input.multiple = options.multiple ?? false
		if (options.accept) input.accept = options.accept
		input.tabIndex = -1
		input.setAttribute('aria-hidden', 'true')
		Object.assign(input.style, {
			position: 'fixed',
			left: '-10000px',
			top: '0',
			width: '1px',
			height: '1px',
			opacity: '0',
			pointerEvents: 'none',
		})

		let settled = false
		const finish = (files: File[]) => {
			if (settled) return
			settled = true
			input.remove()
			resolve(files)
		}
		input.addEventListener('change', () => finish([...(input.files ?? [])]))
		input.addEventListener('cancel', () => finish([]))
		const has_cancel = 'oncancel' in (input as object)
		if (!has_cancel) {
			window.addEventListener('focus', () => {
				setTimeout(() => {
					if (!input.files?.length) finish([])
				}, FOCUS_CANCEL_WAIT_MS)
			}, { once: true })
		}

		document.body.append(input)
		input.click()
	})
}
