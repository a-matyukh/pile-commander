// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest'
import { pick_files } from './pickFiles'

/** The input the chooser opened, caught at its click */
function opened(): Promise<HTMLInputElement> {
	return new Promise((resolve) => {
		const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
			click.mockRestore()
			resolve(this)
		})
	})
}

function choose(input: HTMLInputElement, files: File[]) {
	Object.defineProperty(input, 'files', { value: files, configurable: true })
	input.dispatchEvent(new Event('change'))
}

describe('pick_files', () => {
	afterEach(() => {
		vi.restoreAllMocks()
		document.body.innerHTML = ''
	})

	test('the input is in the page while the chooser is open (iOS drops a detached one)', async () => {
		const input = opened()
		const picked = pick_files({ multiple: true, accept: 'image/*' })
		const element = await input
		expect(element.isConnected).toBe(true)
		expect(element.multiple).toBe(true)
		expect(element.accept).toBe('image/*')
		expect(element.style.opacity).toBe('0')
		const photo = new File(['x'], 'IMG_0001.jpeg', { type: 'image/jpeg' })
		choose(element, [photo])
		expect(await picked).toEqual([photo])
		expect(element.isConnected).toBe(false)
	})

	test('a cancel resolves with no files and takes the input away', async () => {
		const input = opened()
		const picked = pick_files()
		const element = await input
		element.dispatchEvent(new Event('cancel'))
		expect(await picked).toEqual([])
		expect(element.isConnected).toBe(false)
	})

	test('where cancel exists, focus coming back does not end the choice early (a photo is still being prepared)', async () => {
		vi.useFakeTimers()
		try {
			const input = opened()
			const picked = pick_files()
			const element = await input
			window.dispatchEvent(new Event('focus'))
			vi.advanceTimersByTime(10_000)
			const photo = new File(['x'], 'IMG_0002.jpeg', { type: 'image/jpeg' })
			choose(element, [photo])
			expect(await picked).toEqual([photo])
		} finally {
			vi.useRealTimers()
		}
	})
})
