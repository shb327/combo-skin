/** The prerendered HTML says what the page shows, no more (spec 022, Implementation notes): a
 * crawler that reads it gets the same words as a visitor. */
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { gloveTypes, knifeTypes } from '@/data'
import { KARAMBIT_RUBY, MOGUL, combo, fakeApi, screenshotOf } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { prerenderSite } from './prerender'

const TEMPLATE = '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>'
const COMBOS = [
  combo('c1', 9, MOGUL, KARAMBIT_RUBY, null, screenshotOf('c1', 'https://img.combo.skin')),
  combo('c2', 8, MOGUL, KARAMBIT_RUBY, 'Red on gold.', screenshotOf('c2', 'https://img.combo.skin')),
]

/** A prerendered page of today's catalog, with two combos on Mogul and Karambit | Doppler (Ruby). */
function prerendered(path: string): Document {
  const pages = new Map<string, string>()
  prerenderSite(
    {
      read: (file) =>
        file === 'index.html'
          ? TEMPLATE
          : file === 'data/manifest.json'
            ? JSON.stringify({ origins: { site: 'https://combo.skin', images: 'https://img.combo.skin' } })
            : file === 'data/gloves/specialist/mogul.json' || file === 'data/knives/karambit/doppler-ruby.json'
              ? JSON.stringify(COMBOS)
              : file.startsWith('data/')
                ? '[]'
                : null,
      write: (file, html) => pages.set(file, html),
    },
    { catalog: { gloves: gloveTypes, knives: knifeTypes } },
  )
  return new DOMParser().parseFromString(pages.get(path)!, 'text/html')
}

const squash = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim()

/** The page's text as a reader sees it: a line break is a space. */
function shownText(): string {
  const body = document.body.cloneNode(true) as HTMLElement
  for (const br of body.querySelectorAll('br')) br.replaceWith(' ')
  return squash(body.textContent)
}

/** Each heading, paragraph and list item of the prerendered `#root`, as text. */
function lines(doc: Document): string[] {
  return [...doc.getElementById('root')!.querySelectorAll('h1, h2, h3, p, li')]
    .filter((element) => !element.closest('nav'))
    .map((element) => squash(element.textContent))
    .filter(Boolean)
}

describe('the prerendered text', () => {
  it("is the home page's own words and links", () => {
    const doc = prerendered('index.html')
    renderSite('/')
    const shown = shownText()
    for (const line of lines(doc)) {
      // The talk rows show as a title over its line.
      for (const part of line.split(': ')) expect(shown, line).toContain(part)
    }
    const links = [...doc.querySelectorAll('#root a')].map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/gloves', '/knives'])
    for (const href of links) {
      expect(document.querySelector(`main a[href="${href}"]`), href ?? '').not.toBeNull()
    }
  })

  it("is a combos page's heading, summary line and cards, as the page shows them", async () => {
    const doc = prerendered('gloves/specialist/mogul/combos.html')
    const api = fakeApi()
    api.combos('/gloves/specialist/mogul/combos', COMBOS)
    renderSite('/gloves/specialist/mogul/combos', { api })
    await screen.findByText('Red on gold.')
    const shown = shownText()
    for (const line of lines(doc)) {
      // The prerender says "of 10"; the card's score circle shows the number.
      expect(shown, line).toContain(line.replace(/^Score: (\S+) of 10$/, '$1'))
    }
  })

  it.each(['gloves', 'knives/karambit', 'gloves/specialist/mogul/combos'])(
    'has the same way back on /%s as the page',
    (path) => {
      const link = prerendered(`${path}.html`).querySelector('nav[aria-label="Back"] a')!
      renderSite(`/${path}`)
      const shown = document.querySelector('main nav[aria-label="Back"] a')!
      expect(squash(shown.textContent)).toBe(link.textContent)
      for (const name of ['href', 'aria-label']) {
        expect(shown.getAttribute(name)).toBe(link.getAttribute(name))
      }
    },
  )
})

describe('the prerendered pictures', () => {
  it('stay out of sight until the app replaces them, so the page does not jump', () => {
    // Read from disk: the tests load no CSS.
    const css = readFileSync(resolve('src/index.css'), 'utf8')
    expect(css).toMatch(/#root > article > img \{\s*display: none;\s*\}/)
    // Only the prerender puts an article straight in #root.
    const doc = prerendered('gloves/specialist/mogul/combos.html')
    expect(doc.querySelectorAll('#root > article > img')).toHaveLength(2)
  })
})
