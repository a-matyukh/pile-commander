/**
 * A CSS color, as the 3D scene needs it. A card's face goes to the GPU as a
 * picture: what is not painted there is black, unless the card is see-through.
 */

/** A color's solid form, and how solid it is: 0 paints nothing, 1 hides what is behind */
export type ColorParts = { hex: string; alpha: number }

const HEX = /^#[0-9a-f]{6}$/i
const RGBA = /^rgba\((\d+), ?(\d+), ?(\d+), ?([\d.]+)\)$/

const hex_of = (rgb: number[]) => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('')

/** The fill a canvas gives back: #rrggbb, or rgba(…) when it is not solid; null for another form (oklch(…)) */
export function read_back(fill: string): ColorParts | null {
	if (HEX.test(fill)) return { hex: fill, alpha: 1 }
	const match = RGBA.exec(fill)
	return match && { hex: hex_of(match.slice(1, 4).map(Number)), alpha: Number(match[4]) }
}

let probe: CanvasRenderingContext2D | null = null

/** Any CSS color, "transparent" and rgba(…) too */
export function color_parts(color: string): ColorParts {
	if (HEX.test(color)) return { hex: color, alpha: 1 }
	probe ??= document.createElement('canvas').getContext('2d')
	if (!probe) return { hex: '#000000', alpha: 1 }
	// what is not a color leaves it clear, as in CSS
	probe.fillStyle = 'transparent'
	probe.fillStyle = color
	return read_back(String(probe.fillStyle)) ?? painted(probe)
}

/** The color a canvas paints with, as the pixel it paints */
function painted(ctx: CanvasRenderingContext2D): ColorParts {
	ctx.clearRect(0, 0, 1, 1)
	ctx.fillRect(0, 0, 1, 1)
	const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
	return { hex: hex_of([r, g, b]), alpha: a / 255 }
}
