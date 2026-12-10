import { describe, expect, test } from 'vitest'
import { EXPLORER_SETTINGS_DEFAULTS, motion_3d_enabled } from './settings'

describe('animations in the 3D view', () => {
	test('by default they follow the system: off when it asks to reduce motion', () => {
		expect(EXPLORER_SETTINGS_DEFAULTS.motion_3d).toBe('system')
		expect(motion_3d_enabled('system', false)).toBe(true)
		expect(motion_3d_enabled('system', true)).toBe(false)
	})

	test('"on" and "off" hold whatever the system says', () => {
		expect(motion_3d_enabled('on', true)).toBe(true)
		expect(motion_3d_enabled('off', false)).toBe(false)
	})

	test('a value from an older or broken storage follows the system', () => {
		expect(motion_3d_enabled(undefined, true)).toBe(false)
		expect(motion_3d_enabled('sometimes' as 'on', false)).toBe(true)
	})
})

describe('interface size', () => {
	test('Automatic by default: large on a phone, normal elsewhere', async () => {
		const { large_interface } = await import('./settings')
		expect(EXPLORER_SETTINGS_DEFAULTS.size).toBe('auto')
		expect(large_interface('auto', true)).toBe(true)
		expect(large_interface('auto', false)).toBe(false)
		expect(large_interface(undefined, true)).toBe(true)
	})

	test('Normal and Large hold on any screen', async () => {
		const { large_interface } = await import('./settings')
		expect(large_interface('normal', true)).toBe(false)
		expect(large_interface('large', false)).toBe(true)
	})

	test('a phone is a touch screen with its shorter side under 640px, held either way', async () => {
		const { is_phone_screen } = await import('./settings')
		expect(is_phone_screen(true, { width: 390, height: 844 })).toBe(true)
		expect(is_phone_screen(true, { width: 844, height: 390 })).toBe(true)
		// a tablet, a computer with a narrow window, no screen at all
		expect(is_phone_screen(true, { width: 820, height: 1180 })).toBe(false)
		expect(is_phone_screen(false, { width: 390, height: 844 })).toBe(false)
		expect(is_phone_screen(true, null)).toBe(false)
	})
})
