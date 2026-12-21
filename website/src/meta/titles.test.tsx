import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { gloveTypes, knifeTypes } from '@/data'
import { KARAMBIT_RUBY, MOGUL, combo, fakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { prerenderSite } from './prerender'

const TEMPLATE = '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>'
const COMBOS = [combo('c1', 9, MOGUL, KARAMBIT_RUBY), combo('c2', 8, MOGUL, KARAMBIT_RUBY)]

/** The titles the prerender writes for today's catalog, with two combos on Mogul. */
function prerenderedTitles(): Map<string, string> {
  const pages = new Map<string, string>()
  const counts = { gloves: { specialist: { mogul: 2 } }, knives: { karambit: { 'doppler-ruby': 2 } } }
  prerenderSite(
    {
      read: (path) =>
        path === 'index.html'
          ? TEMPLATE
          : path === 'data/manifest.json'
            ? JSON.stringify({ origins: { site: 'https://combo.skin', images: 'https://img.combo.skin' } })
            : path === 'data/combo-counts.json'
              ? JSON.stringify(counts)
              : path === 'data/gloves/specialist/mogul.json' ||
                  path === 'data/knives/karambit/doppler-ruby.json'
                ? JSON.stringify(COMBOS)
                : '[]',
      write: (path, html) => {
        const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]
        if (title) pages.set(path, new DOMParser().parseFromString(title, 'text/html').body.textContent!)
      },
    },
    { catalog: { gloves: gloveTypes, knives: knifeTypes } },
  )
  return pages
}

describe('document.title (criterion 4)', () => {
  it('is the prerendered title of each route, after in-app navigation too', async () => {
    const titles = prerenderedTitles()
    const api = fakeApi()
    api.combos('/gloves/specialist/mogul/combos', COMBOS)
    // Every finish has a data file; one without combos lists none.
    api.combos('/knives/karambit/fade/combos', [])
    const view = renderSite('/', { api })
    expect(document.title).toBe(titles.get('index.html'))

    const routes: [string, string][] = [
      ['/gloves', 'gloves.html'],
      ['/knives', 'knives.html'],
      ['/gloves/specialist', 'gloves/specialist.html'],
      ['/knives/karambit', 'knives/karambit.html'],
      ['/gloves/specialist/mogul/combos', 'gloves/specialist/mogul/combos.html'],
      ['/knives/karambit/fade/combos', 'knives/karambit/fade/combos.html'],
      ['/terms', 'terms.html'],
      ['/privacy', 'privacy.html'],
      ['/credits', 'credits.html'],
      ['/', 'index.html'],
      ['/no/such/page', '404.html'],
    ]
    for (const [route, file] of routes) {
      act(() => view.navigate(route))
      await waitFor(() => expect(document.title, route).toBe(titles.get(file)))
    }
  })

  it('names the count once a combos page has loaded', async () => {
    const api = fakeApi()
    api.combos('/gloves/specialist/mogul/combos', COMBOS)
    renderSite('/gloves/specialist/mogul/combos', { api })
    await waitFor(() =>
      expect(document.title).toBe('Specialist Gloves Mogul: 2 CS2 knife combos – Combo Skin'),
    )
  })

  it('says a type or finish the catalog does not know is not found', () => {
    renderSite('/gloves/no-such-glove')
    expect(document.title).toBe('Page not found – Combo Skin')
  })
})

describe('the catch-all route (criterion 5)', () => {
  it('shows "Page not found" with links home, to gloves and to knives', () => {
    renderSite('/no/such/page')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
    const main = screen.getByRole('main')
    const links = [...main.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    expect(links).toEqual(['/', '/gloves', '/knives'])
  })
})
