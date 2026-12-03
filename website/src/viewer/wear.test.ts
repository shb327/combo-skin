import { describe, expect, it } from 'vitest'
import { SEED_MAX, clampFloat, floatText, parseSeed, stepSeed, wearOf } from './wear'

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
})
