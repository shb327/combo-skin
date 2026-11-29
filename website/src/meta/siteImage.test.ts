import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** A JPEG's size, from its first start-of-frame segment. */
function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let at = 2
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return null
    const marker = bytes[at + 1]
    const length = (bytes[at + 2] << 8) | bytes[at + 3]
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: (bytes[at + 5] << 8) | bytes[at + 6], width: (bytes[at + 7] << 8) | bytes[at + 8] }
    }
    at += 2 + length
  }
  return null
}

describe('the site preview image', () => {
  it('is a 1200 x 630 JPEG at /og.jpg, as every page that names it says', () => {
    const bytes = new Uint8Array(readFileSync('public/og.jpg'))
    expect(jpegSize(bytes)).toEqual({ width: 1200, height: 630 })
  })
})
