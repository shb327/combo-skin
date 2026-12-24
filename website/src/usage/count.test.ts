/** Spec 041, criteria 7 to 9: when and how the counts are sent. */
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countingSite, forgetUsage, setVisibility } from '@/test/usage'
import { count } from './count'

afterEach(forgetUsage)

const define = (name: string, value: unknown) =>
  Object.defineProperty(navigator, name, { value, configurable: true })

describe('sending', () => {
  it('sends once, when the page is hidden, as JSON to its own origin', async () => {
    const site = countingSite()
    count('item_view', 'glove/sport/vice')
    count('search')
    expect(site.beacon).not.toHaveBeenCalled()
    setVisibility('hidden')
    expect(site.beacon).toHaveBeenCalledTimes(1)
    const [url, body] = site.beacon.mock.calls[0]
    expect(url).toBe('/api/counts')
    expect(body.type).toBe('application/json')
    // Nothing else goes with them.
    expect(await site.bodies()).toEqual(['{"events":[["item_view","glove/sport/vice"],["search"]]}'])
    setVisibility('visible')
    setVisibility('hidden')
    window.dispatchEvent(new Event('pagehide'))
    expect(site.beacon).toHaveBeenCalledTimes(1)
  })

  it('sends at 50 without waiting', async () => {
    const site = countingSite()
    for (let i = 0; i < 49; i++) count('search')
    expect(site.beacon).not.toHaveBeenCalled()
    count('search')
    expect(site.beacon).toHaveBeenCalledTimes(1)
    count('playground_open')
    expect((await site.events()).slice(50)).toEqual([['playground_open']])
  })

  it.each([
    ['is missing', undefined],
    ['returns false', () => false],
    [
      'throws',
      () => {
        throw new Error('blocked')
      },
    ],
  ])('drops them silently when sendBeacon %s', (_, sendBeacon) => {
    const site = countingSite()
    define('sendBeacon', sendBeacon)
    const said = (['error', 'warn', 'log'] as const).map((name) => vi.spyOn(console, name))
    count('search')
    expect(() => setVisibility('hidden')).not.toThrow()
    for (const spy of said) expect(spy).not.toHaveBeenCalled()
    // Not tried again.
    define('sendBeacon', site.beacon)
    setVisibility('visible')
    setVisibility('hidden')
    expect(site.beacon).not.toHaveBeenCalled()
  })
})

describe('nothing is counted', () => {
  it.each([
    ['for another origin', () => vi.stubEnv('VITE_SITE_ORIGIN', 'https://example.com')],
    ['without the setting', () => vi.stubEnv('VITE_SITE_ORIGIN', undefined)],
    ['with an empty setting', () => vi.stubEnv('VITE_SITE_ORIGIN', '')],
    ['for an automated browser', () => define('webdriver', true)],
    ['with Global Privacy Control', () => define('globalPrivacyControl', true)],
    ['while the page is hidden', () => setVisibility('hidden')],
  ])('%s', async (_, set) => {
    const site = countingSite()
    set()
    count('search')
    expect(await site.events()).toEqual([])
    expect(site.beacon).not.toHaveBeenCalled()
  })
})

it('keeps nothing in the browser', async () => {
  const site = countingSite()
  count('search')
  await site.events()
  expect([localStorage.length, sessionStorage.length, document.cookie]).toEqual([0, 0, ''])
  for (const file of ['count.ts', 'useViews.ts']) {
    const code = readFileSync(new URL(file, import.meta.url), 'utf8')
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|\.cookie|caches\b/)
  }
})
