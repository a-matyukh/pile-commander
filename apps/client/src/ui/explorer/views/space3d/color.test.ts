import { afterEach, describe, expect, test, vi } from 'vitest'
import { read_back } from './color'

describe('a fill as a canvas gives it back', () => {
	test('a solid color is itself', () => {
		expect(read_back('#fff1b8')).toEqual({ hex: '#fff1b8', alpha: 1 })
	})

	test('a transparent one paints nothing, however the browser writes it', () => {
		expect(read_back('rgba(0, 0, 0, 0)')?.alpha).toBe(0)
		expect(read_back('rgba(0, 0, 0, 0.0)')?.alpha).toBe(0)
	})

	test('a see-through one keeps its shade, and how solid it is', () => {
		expect(read_back('rgba(255, 241, 184, 0.5)')).toEqual({ hex: '#fff1b8', alpha: 0.5 })
		expect(read_back('rgba(0, 10, 255, .25)')).toEqual({ hex: '#000aff', alpha: 0.25 })
	})

	test('a color kept as it was written says nothing: its pixel is read', () => {
		expect(read_back('oklch(0.7 0.1 200)')).toBeNull()
	})
})

describe('any CSS color', () => {
	/** A canvas that knows these colors, and leaves its fill as it was for anything else */
	const known: Record<string, string> = {
		transparent: 'rgba(0, 0, 0, 0)',
		white: '#ffffff',
		'#fff8': 'rgba(255, 255, 255, 0.533)',
		'oklch(0.85 0.1 200)': 'oklch(0.85 0.1 200)',
	}

	afterEach(() => vi.unstubAllGlobals())

	test('a name, a see-through color, a newer form; what is not a color paints nothing, as in CSS', async () => {
		let fill = '#000000'
		const canvas = {
			get fillStyle() { return fill },
			set fillStyle(value: string) { fill = known[value] ?? fill },
			clearRect: () => {},
			fillRect: () => {},
			getImageData: () => ({ data: [118, 226, 230, 255] }),
		}
		vi.stubGlobal('document', { createElement: () => ({ getContext: () => canvas }) })
		vi.resetModules()
		const { color_parts } = await import('./color')
		expect(color_parts('#FFF1B8')).toEqual({ hex: '#FFF1B8', alpha: 1 })
		expect(color_parts('white')).toEqual({ hex: '#ffffff', alpha: 1 })
		expect(color_parts('transparent').alpha).toBe(0)
		expect(color_parts('#fff8')).toEqual({ hex: '#ffffff', alpha: 0.533 })
		expect(color_parts('oklch(0.85 0.1 200)')).toEqual({ hex: '#76e2e6', alpha: 1 })
		expect(color_parts('not a color').alpha).toBe(0)
	})
})
