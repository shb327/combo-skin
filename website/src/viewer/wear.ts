/** The playground's float and seed rules (spec 032): the game's wear names, and keeping a float or
 * seed inside what the viewer accepts. */

/** A finish's lowest and highest float. */
export type Range = [min: number, max: number]

export interface Wear {
  name: string
  /** The band runs from the one before's end up to this float. */
  to: number
}

export const WEARS: Wear[] = [
  { name: 'Factory New', to: 0.07 },
  { name: 'Minimal Wear', to: 0.15 },
  { name: 'Field-Tested', to: 0.38 },
  { name: 'Well-Worn', to: 0.45 },
  { name: 'Battle-Scarred', to: 1 },
]

export const SEED_MAX = 1000

/** The slider's step, and the precision of every float the playground sets. */
export const FLOAT_STEP = 0.001

const round = (value: number) => Math.round(value / FLOAT_STEP) * FLOAT_STEP
// Rounded twice: `65 * 0.001` is 0.065000…01, which would be sent as such.
const tidy = (value: number) => Number(round(value).toFixed(3))

/** The wear name of a float. */
export function wearOf(float: number): Wear {
  return WEARS.find((wear) => float < wear.to) ?? WEARS[WEARS.length - 1]
}

/** A float to 0.001, inside the range. */
export function clampFloat(value: number, [min, max]: Range): number {
  return Math.min(max, Math.max(min, tidy(value)))
}

export const floatText = (float: number) => float.toFixed(3)

const clampSeed = (seed: number) => Math.min(SEED_MAX, Math.max(0, seed))

/** A typed seed: rounded and kept from 0 to 1000; empty or not a number, the current seed. */
export function parseSeed(text: string, current: number): number {
  const typed = text.trim()
  const value = Number(typed)
  if (typed === '' || !Number.isFinite(value)) return current
  return clampSeed(Math.round(value))
}

export const stepSeed = (seed: number, by: number) => clampSeed(seed + by)
