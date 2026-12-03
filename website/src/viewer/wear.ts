/** The playground's float and seed rules (spec 032): the game's wear names, the float a wear chip
 * sets, and keeping a float or seed inside what the viewer accepts. */

/** A finish's lowest and highest float. */
export type Range = [min: number, max: number]

export interface Wear {
  short: string
  name: string
  /** The band's lowest float; it runs up to the next band's. */
  from: number
  to: number
}

export const WEARS: Wear[] = [
  { short: 'FN', name: 'Factory New', from: 0, to: 0.07 },
  { short: 'MW', name: 'Minimal Wear', from: 0.07, to: 0.15 },
  { short: 'FT', name: 'Field-Tested', from: 0.15, to: 0.38 },
  { short: 'WW', name: 'Well-Worn', from: 0.38, to: 0.45 },
  { short: 'BS', name: 'Battle-Scarred', from: 0.45, to: 1 },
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

/** The wears a range reaches, each with the float its chip sets: the middle of where the band and
 * the range overlap, to 0.001. */
export function wearsIn([min, max]: Range): { wear: Wear; value: number }[] {
  return WEARS.filter((wear) => min < wear.to && max > wear.from).map((wear) => ({
    wear,
    value: tidy((Math.max(min, wear.from) + Math.min(max, wear.to)) / 2),
  }))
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

/** A whole number from 0 to 1000 other than the current seed, each equally likely. */
export function randomSeed(current: number, random: () => number = Math.random): number {
  const picked = Math.floor(random() * SEED_MAX)
  return picked >= current ? picked + 1 : picked
}
