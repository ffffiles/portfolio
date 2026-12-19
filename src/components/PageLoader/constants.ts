/** Look of the reveal. Matches the defaults of the standalone ripple-reveal effect. */
export const REVEAL_MS = 2000
export const RAINBOW = 0.8
/** Colour of the cover. Must match --surface-white so there is no flash before the app renders. */
export const COVER_RGB: readonly [number, number, number] = [254, 254, 254]

/** Reveal anyway after this long, so a slow asset never holds the page hostage. */
export const MAX_WAIT_MS = 3000
export const FALLBACK_FADE_MS = 400

/** Wave front position at which the page is clear enough for its own entrance to be seen. */
export const OPEN_AT_FRONT = 0.35

/** Width of the soft wave front, as a share of the distance to the far corner. */
export const FRONT_WIDTH = 0.5
const FRONT_START = -0.7
const FRONT_END = 1.6

/** Position of the wave front for progress t (0..1): 0 = top-left corner, 1 = bottom-right. */
export function frontAt(t: number): number {
  const eased = 1 - (1 - t) ** 2
  return FRONT_START + (FRONT_END - FRONT_START) * eased
}

/**
 * Stacked blurs that build up ahead of the wave. `from`/`to` are distances from
 * the front, in front widths (negative = the wave has already passed).
 */
export const BLUR_LAYERS = [
  { blur: 3, from: -0.5, to: 0 },
  { blur: 10, from: -0.1, to: 0.5 },
  { blur: 24, from: 0.3, to: 0.9 },
] as const
