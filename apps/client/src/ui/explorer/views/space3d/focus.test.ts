import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, test } from 'vitest'
import { focus_radius, type Box } from './focus'
import type { View } from './home'

const DEG = Math.PI / 180
const CARD = 24 * DEG
const MODEL = 58 * DEG
const desktop: View = { fov: 35 * DEG, aspect: 1156 / 790, height: 790 }
const phone: View = { fov: 35 * DEG, aspect: 390 / 734, height: 734 }

/** A box of this width, height and depth in the middle of the view */
const box = (w: number, h: number, d: number, turn = 0): Box => ({
	min: { x: -w / 2, y: -h / 2, z: -d / 2 },
	max: { x: w / 2, y: h / 2, z: d / 2 },
	turn,
})

/** How far a box reaches from the center of the view, 1 is its edge, as three's own camera shows it */
function reach({ min, max, turn }: Box, view: View, radius: number, phi: number, theta = 0) {
	const camera = new PerspectiveCamera(view.fov / DEG, view.aspect, 0.1, 400)
	camera.position.setFromSphericalCoords(radius, phi, theta)
	camera.lookAt(0, 0, 0)
	camera.updateMatrixWorld()
	let across = 0
	let up = 0
	for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
		const corner = new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), turn).project(camera)
		across = Math.max(across, Math.abs(corner.x))
		up = Math.max(up, Math.abs(corner.y))
	}
	return { across, up }
}

describe('how near the camera comes to an item', () => {
	test('on a wide screen as the size says, whatever has to be in view and wherever it is seen from', () => {
		expect(focus_radius(5.9, [box(2.97, 0, 2.97)], desktop, CARD, 0)).toBe(5.9)
		expect(focus_radius(5.9, [box(40, 40, 40, 1)], desktop, MODEL, 0.7)).toBe(5.9)
	})

	test('on a phone held upright a card is in view from side to side, with a small margin', () => {
		const card = box(2.97, 0, 2.97)
		// as near as on a wide screen its sides are out of view
		expect(reach(card, phone, 5.9, CARD).across).toBeGreaterThan(1.5)
		const radius = focus_radius(5.9, [card], phone, CARD, 0)
		const { across, up } = reach(card, phone, radius, CARD)
		expect(across).toBeCloseTo(0.95)
		expect(up).toBeLessThan(0.82)
	})

	test('a card much higher than wide is in view there anyway: it is seen as near as on a wide screen', () => {
		const card = box(1.37, 0, 4.37)
		expect(focus_radius(8.7, [card], phone, CARD, 0)).toBe(8.7)
		expect(reach(card, phone, 8.7, CARD).across).toBeLessThan(0.95)
	})

	test('a card seen from its corner is in view too', () => {
		const card = box(2.97, 0, 1.4)
		for (const theta of [-2.4, -0.8, 0.5, 1.6]) {
			const radius = focus_radius(5.9, [card], phone, CARD, theta)
			const { across, up } = reach(card, phone, radius, CARD, theta)
			expect(across).toBeLessThan(0.951)
			expect(up).toBeLessThan(0.821)
		}
	})

	test('a model turned about its axis is in view as it stands, wherever it is seen from', () => {
		for (const [turn, theta] of [[90, 0], [30, -50], [-40, 45]]) {
			const long = box(1.1, 0.8, 2.5, turn * DEG)
			const radius = focus_radius(6.7, [long], phone, MODEL, theta * DEG)
			expect(reach(long, phone, radius, MODEL, theta * DEG).across).toBeCloseTo(0.95)
		}
		// end on it is narrow, and seen from as near as on a wide screen
		expect(focus_radius(6.7, [box(1.1, 0.8, 2.5)], phone, MODEL, 0)).toBe(6.7)
	})

	test('a tall model is in view from top to bottom, clear of the toolbar', () => {
		const tower = box(0.7, 4.2, 1.4)
		const radius = focus_radius(6.7, [tower], phone, MODEL, 0)
		expect(radius).toBeGreaterThan(6.7)
		expect(reach(tower, phone, radius, MODEL).up).toBeCloseTo(0.82)
	})

	test('what stands out on one side is in view from either side', () => {
		const at = { x: 1.5, y: 1.2, z: 0 }
		const buttons: Box = { min: at, max: at, turn: 0 }
		for (const theta of [-0.4, 0.4]) {
			const radius = focus_radius(2, [buttons], phone, MODEL, theta)
			expect(reach(buttons, phone, radius, MODEL, theta).across).toBeCloseTo(0.95)
		}
	})

	test('of several boxes, the one that needs the camera farther back decides', () => {
		const near = box(1, 0, 1)
		const far = box(2.97, 0, 2.97)
		const alone = focus_radius(2, [far], phone, CARD, 0)
		expect(alone).toBeGreaterThan(focus_radius(2, [near], phone, CARD, 0))
		expect(focus_radius(2, [near, far], phone, CARD, 0)).toBe(alone)
		expect(focus_radius(2, [far, near], phone, CARD, 0)).toBe(alone)
	})
})
