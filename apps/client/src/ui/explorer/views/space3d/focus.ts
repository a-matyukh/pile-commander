import type { View } from './home'

/**
 * How near the camera comes to an item. On a wide screen that goes by the
 * item's size alone. In a view taller than it is wide (a phone held upright)
 * the item's sides would be out of view from there: the camera stops farther
 * back, where the whole item shows.
 */

/**
 * The share of such a view an item may take, from its center each way:
 * across, all but a small margin; up and down, as much as an item takes on a
 * wide screen, clear of the toolbar at the bottom
 */
const ACROSS = 0.95
const UP = 0.82

type Point = { x: number; y: number; z: number }

/** A box around the point the camera looks at, scene units, turned about the upright axis through that point */
export type Box = { min: Point; max: Point; turn: number }

/**
 * The camera's distance from an item it looks at from `phi` above and `theta`
 * around. `wide`: the distance on a wide screen, and the least on a narrow
 * one; `boxes`: what has to be in view there
 */
export function focus_radius(wide: number, boxes: readonly Box[], view: View, phi: number, theta: number): number {
	if (view.aspect >= 1) return wide
	const up = Math.tan(view.fov / 2) * UP
	const across = Math.tan(view.fov / 2) * view.aspect * ACROSS
	let radius = wide
	for (const { min, max, turn } of boxes) {
		const cos = Math.cos(turn - theta)
		const sin = Math.sin(turn - theta)
		for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
			// the corner as the camera sees it: off the view's center, and nearer than it
			const aside = x * cos + z * sin
			const ahead = z * cos - x * sin
			const above = y * Math.sin(phi) - ahead * Math.cos(phi)
			const nearer = y * Math.cos(phi) + ahead * Math.sin(phi)
			radius = Math.max(radius, nearer + Math.abs(aside) / across, nearer + Math.abs(above) / up)
		}
	}
	return radius
}
