import { describe, expect, it } from 'vitest'
import { SEED_MAX, clampFloat, floatText, parseSeed, randomSeed, stepSeed, wearOf, wearsIn, type Range } from './wear'

/** The chips of a range, as "short value". */
const chips = (range: Range) => wearsIn(range).map(({ wear, value }) => `${wear.short} ${value}`)

describe('wear names', () => {
  it('follow the game’s bands', () => {
    expect(wearOf(0).name).toBe('Factory New')
    expect(wearOf(0.0699).name).toBe('Factory New')
    expect(wearOf(0.07).name).toBe('Minimal Wear')
    expect(wearOf(0.15).name).toBe('Field-Tested')
    expect(wearOf(0.38).name).toBe('Well-Worn')
    expect(wearOf(0.45).name).toBe('Battle-Scarred')
    expect(wearOf(1).name).toBe('Battle-Scarred')
  })

  // Every range the catalog has (spec 032, Context).
  it.each([
    [[0.06, 0.8], ['FN 0.065', 'MW 0.11', 'FT 0.265', 'WW 0.415', 'BS 0.625']],
    [[0, 0.08], ['FN 0.035', 'MW 0.075']],
    [[0, 1], ['FN 0.035', 'MW 0.11', 'FT 0.265', 'WW 0.415', 'BS 0.725']],
    [[0, 0.85], ['FN 0.035', 'MW 0.11', 'FT 0.265', 'WW 0.415', 'BS 0.65']],
    [[0, 0.65], ['FN 0.035', 'MW 0.11', 'FT 0.265', 'WW 0.415', 'BS 0.55']],
    [[0, 0.5], ['FN 0.035', 'MW 0.11', 'FT 0.265', 'WW 0.415', 'BS 0.475']],
    [[0, 0.48], ['FN 0.035', 'MW 0.11', 'FT 0.265', 'WW 0.415', 'BS 0.465']],
    [[0.01, 0.26], ['FN 0.04', 'MW 0.11', 'FT 0.205']],
    [[0.4, 1], ['WW 0.425', 'BS 0.725']],
  ] as [Range, string[]][])('of %j reach %j, each set to the middle of its band', (range, expected) => {
    expect(chips(range)).toEqual(expected)
  })

  it('a chip’s value is inside its band and the range', () => {
    for (const range of [[0.06, 0.8], [0, 0.08], [0.4, 1], [0.01, 0.26]] as Range[]) {
      for (const { wear, value } of wearsIn(range)) {
        expect(wearOf(value)).toBe(wear)
        expect(value).toBeGreaterThanOrEqual(range[0])
        expect(value).toBeLessThanOrEqual(range[1])
      }
    }
  })
})

describe('a float', () => {
  it('is rounded to 0.001 and kept inside the range', () => {
    expect(clampFloat(0.12345, [0.06, 0.8])).toBe(0.123)
    expect(clampFloat(0.01, [0.06, 0.8])).toBe(0.06)
    expect(clampFloat(0.9, [0.06, 0.8])).toBe(0.8)
    expect(clampFloat(0.5, [0, 0.08])).toBe(0.08)
    expect(clampFloat(0.0804, [0, 0.08])).toBe(0.08)
  })

  it('is shown with three decimals', () => {
    expect(floatText(0.15)).toBe('0.150')
    expect(floatText(0.06)).toBe('0.060')
    expect(floatText(0.065)).toBe('0.065')
  })
})

describe('a seed', () => {
  it('typed, is a whole number from 0 to 1000, or the current one', () => {
    expect(parseSeed('1500', 7)).toBe(SEED_MAX)
    expect(parseSeed('-3', 7)).toBe(0)
    expect(parseSeed('12.6', 7)).toBe(13)
    expect(parseSeed(' 42 ', 7)).toBe(42)
    expect(parseSeed('', 7)).toBe(7)
    expect(parseSeed('abc', 7)).toBe(7)
  })

  it('steps by one and stops at 0 and 1000', () => {
    expect(stepSeed(5, 1)).toBe(6)
    expect(stepSeed(5, -3)).toBe(2)
    expect(stepSeed(0, -1)).toBe(0)
    expect(stepSeed(1000, 1)).toBe(1000)
  })

  it('random, is a whole number from 0 to 1000 other than the current one', () => {
    expect(randomSeed(0, () => 0)).toBe(1)
    expect(randomSeed(5, () => 0)).toBe(0)
    expect(randomSeed(1000, () => 0.9999999)).toBe(999)
    expect(randomSeed(500, () => 0.9999999)).toBe(1000)
    for (let i = 0; i < 200; i++) {
      const seed = randomSeed(387)
      expect(Number.isInteger(seed)).toBe(true)
      expect(seed).toBeGreaterThanOrEqual(0)
      expect(seed).toBeLessThanOrEqual(SEED_MAX)
      expect(seed).not.toBe(387)
    }
  })
})
