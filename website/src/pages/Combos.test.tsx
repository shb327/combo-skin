import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  KARAMBIT_RUBY,
  MOGUL,
  ORIGIN,
  combo,
  dataPath,
  deferred,
  fakeApi,
  item,
  json,
  notFound,
  screenshotOf,
} from '@/test/fakeApi'
import { renderSite } from '@/test/render'

const MOGUL_PATH = '/gloves/specialist/mogul/combos'
const RUBY_PATH = '/knives/karambit/doppler-ruby/combos'

const M9 = item({
  type_slug: 'm9-bayonet',
  type_name: 'M9 Bayonet',
  finish_slug: 'urban-masked',
  display_name: 'Urban Masked',
})
const BUTTERFLY = item({
  type_slug: 'butterfly',
  type_name: 'Butterfly Knife',
  finish_slug: 'fade',
  display_name: 'Fade',
})
const KIMONO = item({
  type_slug: 'specialist',
  type_name: 'Specialist Gloves',
  finish_slug: 'crimson-kimono',
  display_name: 'Crimson Kimono',
})
const PANDORA = item({
  type_slug: 'sport',
  type_name: 'Sport Gloves',
  finish_slug: 'pandoras-box',
  display_name: "Pandora's Box",
})

// The catalog's Vanilla knives have no float range, so no float or pattern to choose.
const BAYONET_VANILLA = item({
  type_slug: 'bayonet',
  type_name: 'Bayonet',
  finish_slug: 'vanilla',
  display_name: 'Vanilla',
  float_min: null,
  float_max: null,
})

/** The line under the heading for one combo on Mogul's page. */
const ONE_M9 = '1 CS2 knife combo for the Specialist Gloves Mogul.'

const cards = () => screen.queryAllByRole('article')
/** A card's condition rows, as "Glove Pattern: 2, 179". */
const conditions = (card: HTMLElement) =>
  Array.from(card.querySelectorAll('.border-t > div'), (row) => row.textContent)
/** The line under the finish name: the number of combos, or null when there is none. */
const countLine = () =>
  screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent ?? null
const titles = () => cards().map((card) => within(card).getByRole('heading').textContent)

async function loaded() {
  await waitFor(() => expect(screen.queryByText('Loading combos…')).not.toBeInTheDocument())
}

describe('a glove finish page', () => {
  it("shows its finish's whole name on phones, cut to one line only above", async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [])
    renderSite(MOGUL_PATH, { api })
    await screen.findByText('No combos yet')
    const name = screen.getByRole('heading', { level: 1 })
    expect(name).toHaveClass('md:truncate')
    expect(name).not.toHaveClass('truncate')
  })

  it('lists the published combos in the order the API returns them', async () => {
    const api = fakeApi()
    // Not by rating: the page keeps the API's order.
    api.combos(MOGUL_PATH, [
      combo('a', 7.5, MOGUL, M9),
      combo('b', 9.5, MOGUL, KARAMBIT_RUBY),
      combo('c', 8.88, MOGUL, BUTTERFLY),
    ])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    expect(titles()).toEqual([
      'M9 Bayonet | Urban Masked',
      'Karambit | Doppler (Ruby)',
      'Butterfly Knife | Fade',
    ])
    expect(api.requests).toEqual([
      { url: `${ORIGIN}${dataPath(MOGUL_PATH)}`, method: 'GET', credentials: 'omit', redirect: 'error' },
    ])
  })

  it('shows the rating, conditions and description of a combo', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [
      combo(
        'a',
        8.88,
        { ...MOGUL, seeds: [2, 179] },
        { ...KARAMBIT_RUBY, float_from: 0, float_to: 0.01 },
        'Any ruby works.\nThe darker the better.',
      ),
      combo('b', 9.5, MOGUL, M9),
      combo('c', 7.6, MOGUL, BUTTERFLY),
    ])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [first, second, third] = cards()
    expect(within(first).getByRole('heading')).toHaveTextContent('Karambit | Doppler (Ruby)')
    expect(within(first).getByText('8.88')).toHaveStyle({ color: '#00DE12' })
    expect(within(second).getByText('9.5')).toHaveStyle({ color: '#00DE12' })
    expect(within(third).getByText('7.6')).toHaveStyle({ color: '#84cc16' })

    const description = within(first).getByText(/Any ruby works/)
    expect(description.textContent).toBe('Any ruby works.\nThe darker the better.')

    expect(second).not.toHaveTextContent('No description available.')
    expect(second.querySelectorAll('p')).toHaveLength(0)
  })

  it('shows the four conditions in order, with the values a combo sets', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [
      combo('a', 8, { ...MOGUL, seeds: [2, 179] }, { ...KARAMBIT_RUBY, float_from: 0, float_to: 0.01 }),
    ])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    expect(conditions(cards()[0])).toEqual([
      'Glove Pattern: 2, 179',
      'Knife Pattern: Any',
      'Glove Float: Any',
      'Knife Float: 0 - 0.01',
    ])
  })

  it('says "Any" for every condition a combo leaves open', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    expect(conditions(cards()[0])).toEqual([
      'Glove Pattern: Any',
      'Knife Pattern: Any',
      'Glove Float: Any',
      'Knife Float: Any',
    ])
  })

  it('says "None" for the pattern and float of a Vanilla knife', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, BAYONET_VANILLA)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    expect(conditions(cards()[0])).toEqual([
      'Glove Pattern: Any',
      'Knife Pattern: None',
      'Glove Float: Any',
      'Knife Float: None',
    ])
  })

  it('names the pattern group before its seeds', async () => {
    const api = fakeApi()
    const blueGem = { slug: 'blue-gem', name: 'Blue Gem' }
    const karambit = item({
      type_slug: 'karambit',
      type_name: 'Karambit',
      finish_slug: 'case-hardened',
      display_name: 'Case Hardened',
      seeds: [387],
      pattern_group: blueGem,
    })
    api.combos(MOGUL_PATH, [combo('a', 8, { ...MOGUL, seeds: [2, 179] }, karambit)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    expect(conditions(cards()[0])).toEqual([
      'Glove Pattern: 2, 179',
      'Knife Pattern: Blue Gem · 387',
      'Glove Float: Any',
      'Knife Float: Any',
    ])
  })

  it('shows a pattern group name as text, never as HTML', async () => {
    const api = fakeApi()
    const knife = { ...M9, seeds: [1], pattern_group: { slug: 'x', name: '<b>x</b>' } }
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, knife)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    expect(conditions(cards()[0])[1]).toBe('Knife Pattern: <b>x</b> · 1')
    expect(cards()[0].querySelector('b')).toBeNull()
  })

  it('shows a description as text, never as HTML', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9, '<b>x</b>')])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [card] = cards()
    expect(within(card).getByText('<b>x</b>')).toBeInTheDocument()
    expect(card.querySelector('b')).toBeNull()
  })

  it('shows the glove and the knife pictures side by side', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [
      combo('a', 8, MOGUL, KARAMBIT_RUBY),
      combo('b', 7, MOGUL, {
        ...M9,
        image_url: 'https://example.com/m9.png',
        fallback_image_url: 'https://example.com/m9-game.png',
      }),
      combo('c', 6, MOGUL, { ...M9, image_url: 'https://example.com/m9.png' }),
    ])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [first, second, third] = cards()
    const pictures = within(first).getAllByRole('img')
    expect(pictures.map((p) => p.getAttribute('alt'))).toEqual([
      'Specialist Gloves | Mogul',
      'Karambit | Doppler (Ruby)',
    ])
    expect(pictures.map((p) => p.getAttribute('src'))).toEqual([MOGUL.image_url, KARAMBIT_RUBY.image_url])
    for (const picture of pictures) {
      expect(picture).toHaveAttribute('loading', 'lazy')
      expect(picture).toHaveAttribute('referrerpolicy', 'no-referrer')
    }
    // A picture with neither URL on an image host the site loads from is not shown; its half
    // stays empty.
    expect(within(second).getAllByRole('img').map((p) => p.getAttribute('alt'))).toEqual([
      'Specialist Gloves | Mogul',
    ])
    // With our copy off the host but the game's picture on it, the game's is shown.
    expect(within(third).getAllByRole('img').map((p) => p.getAttribute('src'))).toEqual([
      MOGUL.image_url,
      M9.fallback_image_url,
    ])
  })

  it('shows the screenshot in place of the pictures when the combo has one', async () => {
    const api = fakeApi()
    const shot = screenshotOf('a')
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, KARAMBIT_RUBY, null, shot)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [card] = cards()
    const [image, ...others] = within(card).getAllByRole('img')
    expect(others).toEqual([])
    expect(image).toHaveAttribute('alt', 'Specialist Gloves Mogul with Karambit Doppler (Ruby), CS2 combo')
    expect(image).toHaveAttribute(
      'srcset',
      shot.images.map((version) => `${version.url} ${version.width}w`).join(', '),
    )
    expect(image).toHaveAttribute('sizes', '(min-width: 1024px) 50vw, 100vw')
    expect(image).toHaveAttribute('src', shot.images[1].url)
    expect(image).toHaveAttribute('width', '1920')
    expect(image).toHaveAttribute('height', '1080')
    // The first card's, the largest thing on the page, loads at once.
    expect(image).not.toHaveAttribute('loading')
    expect(image).toHaveAttribute('fetchpriority', 'high')
    expect(image).toHaveAttribute('decoding', 'async')
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer')
  })

  it("loads the first card's screenshot at once and the others lazily", async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [
      combo('a', 9, MOGUL, KARAMBIT_RUBY, null, screenshotOf('a')),
      combo('b', 8, MOGUL, M9, null, screenshotOf('b')),
      combo('c', 7, MOGUL, BUTTERFLY, null, screenshotOf('c')),
    ])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [first, ...rest] = cards().map((card) => within(card).getByRole('img'))
    expect(first).toHaveAttribute('fetchpriority', 'high')
    expect(first).not.toHaveAttribute('loading')
    for (const image of rest) {
      expect(image).toHaveAttribute('loading', 'lazy')
      expect(image).not.toHaveAttribute('fetchpriority')
    }
  })

  it("links each card's heading to the paired finish's combos page the catalog knows", async () => {
    const api = fakeApi()
    const unknown = item({ type_slug: 'karambit', type_name: 'Karambit', finish_slug: 'nope', display_name: 'Nope' })
    api.combos(MOGUL_PATH, [combo('a', 9, MOGUL, KARAMBIT_RUBY), combo('b', 8, MOGUL, unknown)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [known, other] = cards()
    expect(within(known).getByRole('link', { name: 'Karambit | Doppler (Ruby)' })).toHaveAttribute(
      'href',
      '/knives/karambit/doppler-ruby/combos',
    )
    expect(within(other).getByRole('heading')).toHaveTextContent('Karambit | Nope')
    expect(within(other).queryByRole('link')).toBeNull()
  })

  it("opens the paired finish's page from a card's heading", async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 9, MOGUL, KARAMBIT_RUBY)])
    api.combos(RUBY_PATH, [combo('a', 9, MOGUL, KARAMBIT_RUBY)])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    await userEvent.click(screen.getByRole('link', { name: 'Karambit | Doppler (Ruby)' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Karambit | Doppler (Ruby)' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Specialist Gloves | Mogul' })).toHaveAttribute(
      'href',
      '/gloves/specialist/mogul/combos',
    )
  })

  it('shows the finish pictures without a usable screenshot', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [
      combo('a', 9, MOGUL, KARAMBIT_RUBY),
      combo('b', 8, MOGUL, M9, null, screenshotOf('b', 'https://images.example.com')),
      combo('c', 7, MOGUL, BUTTERFLY, null, {
        ...screenshotOf('c'),
        images: [...screenshotOf('c').images.slice(0, 2), { ...screenshotOf('x', 'https://example.com').images[2] }],
      }),
      combo('d', 6, MOGUL, KARAMBIT_RUBY, null, screenshotOf('d')),
    ])
    renderSite(MOGUL_PATH, { api })
    await loaded()

    const [none, otherOrigin, oneOff, failing] = cards()
    for (const card of [none, otherOrigin, oneOff]) {
      const alts = within(card).getAllByRole('img').map((p) => p.getAttribute('alt'))
      expect(alts).toHaveLength(2)
      expect(alts[0]).toBe('Specialist Gloves | Mogul')
    }
    const shown = within(failing).getByRole('img')
    expect(shown).toHaveAttribute('srcset')
    fireEvent.error(shown)
    expect(within(failing).getAllByRole('img').map((p) => p.getAttribute('alt'))).toEqual([
      'Specialist Gloves | Mogul',
      'Karambit | Doppler (Ruby)',
    ])
  })

  it('says it is loading, then counts the combos', async () => {
    const api = fakeApi()
    const answer = deferred()
    api.reply(answer.reply)
    renderSite(MOGUL_PATH, { api })

    expect(await screen.findByText('Loading combos…')).toBeInTheDocument()
    // No count yet: the line under the heading is an empty stand-in.
    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling).toHaveClass('invisible')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Specialist Gloves | Mogul')

    answer.resolve(json([combo('a', 8, MOGUL, M9), combo('b', 7, MOGUL, KARAMBIT_RUBY), combo('c', 6, MOGUL, BUTTERFLY)]))
    expect(
      await screen.findByText('3 CS2 knife combos for the Specialist Gloves Mogul, best rated first.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Loading combos…')).toBeNull()
  })

  it('keeps the line\'s room and a screen\'s height while loading', async () => {
    const api = fakeApi()
    const answer = deferred()
    api.reply(answer.reply)
    renderSite(MOGUL_PATH, { api })
    expect(await screen.findByText('Loading combos…')).toBeInTheDocument()

    // The empty line wraps like a real one, takes its size and room, and is neither seen nor read.
    const heading = screen.getByRole('heading', { level: 1 })
    const room = heading.nextElementSibling
    expect(room).toHaveAttribute('aria-hidden', 'true')
    expect(room).toHaveClass('invisible', 'text-xs', 'md:text-sm', 'mt-1')
    expect(room).toHaveTextContent('10 CS2 knife combos for the Specialist Gloves Mogul, best rated first.')
    // The footer starts below the screen, so the cards don't push it down.
    expect(heading.closest('.min-h-svh')).not.toBeNull()

    answer.resolve(json([combo('a', 8, MOGUL, M9)]))
    expect(await screen.findByText(ONE_M9)).toBeInTheDocument()
    const line = screen.getByRole('heading', { level: 1 }).nextElementSibling
    expect(line).toHaveTextContent(ONE_M9)
    expect(line).not.toHaveAttribute('aria-hidden')
    expect(line).not.toHaveClass('invisible')
    expect(line).toHaveClass('text-xs', 'md:text-sm', 'mt-1')
    expect(document.querySelector('.min-h-svh')).toBeNull()
  })

  it('says "1 combo" for one', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
    renderSite(MOGUL_PATH, { api })
    expect(await screen.findByText(ONE_M9)).toBeInTheDocument()
  })

  it('says "No combos yet" once when there are none', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [])
    renderSite(MOGUL_PATH, { api })
    expect(await screen.findByText('No combos yet')).toBeInTheDocument()
    expect(screen.getAllByText(/No combos/)).toHaveLength(1)
    expect(cards()).toHaveLength(0)
  })
})

describe('a knife finish page', () => {
  it('lists its combos, titled with the gloves', async () => {
    const api = fakeApi()
    api.combos(RUBY_PATH, [
      combo('a', 9, KIMONO, KARAMBIT_RUBY),
      combo('b', 8, MOGUL, KARAMBIT_RUBY),
      combo('c', 8, PANDORA, KARAMBIT_RUBY),
    ])
    renderSite(RUBY_PATH, { api })

    expect(
      await screen.findByText('3 CS2 glove combos for the Karambit Doppler (Ruby), best rated first.'),
    ).toBeInTheDocument()
    expect(titles()).toEqual([
      'Specialist Gloves | Crimson Kimono',
      'Specialist Gloves | Mogul',
      "Sport Gloves | Pandora's Box",
    ])
    expect(api.requests.map((r) => r.url)).toEqual([`${ORIGIN}${dataPath(RUBY_PATH)}`])
  })
})

describe('failures', () => {
  afterEach(() => {
    onlineManager.setOnline(true)
  })

  it('hides the count when a later refresh fails', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
    const site = renderSite(MOGUL_PATH, { api })
    expect(await screen.findByText(ONE_M9)).toBeInTheDocument()

    api.reply('network-error', 'network-error')
    await act(() => site.queryClient.refetchQueries().catch(() => {}))

    expect(await screen.findByText('Combos could not be loaded.')).toBeInTheDocument()
    expect(countLine()).toBeNull()
    expect(cards()).toHaveLength(0)
  })

  it('says the combos could not be loaded when the browser is offline', async () => {
    onlineManager.setOnline(false)
    const api = fakeApi()
    api.reply('network-error', 'network-error')
    renderSite(MOGUL_PATH, { api })

    expect(await screen.findByText('Combos could not be loaded.')).toBeInTheDocument()
    expect(api.requests).toHaveLength(2)

    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(ONE_M9)).toBeInTheDocument()
  })

  it('says the finish was not found on a 404, without retrying', async () => {
    const api = fakeApi()
    api.reply(notFound())
    renderSite(MOGUL_PATH, { api })

    expect(await screen.findByText('This finish was not found.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(countLine()).toBeNull()
    expect(api.requests).toHaveLength(1)
  })

  it.each([
    ['no response', () => 'network-error' as const],
    ['a 500', () => json({ detail: 'internal' }, 500)],
    ['a body that is not a list', () => json({ items: [] })],
  ])('retries once after %s, then offers to try again', async (_, failure) => {
    const api = fakeApi()
    api.reply(failure(), failure())
    renderSite(MOGUL_PATH, { api })

    expect(await screen.findByText('Combos could not be loaded.')).toBeInTheDocument()
    expect(api.requests).toHaveLength(2)
    expect(countLine()).toBeNull()

    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(ONE_M9)).toBeInTheDocument()
    expect(titles()).toEqual(['M9 Bayonet | Urban Masked'])
    expect(api.requests).toHaveLength(3)
    expect(screen.queryByText('Combos could not be loaded.')).toBeNull()
  })
})

describe('finishes the site does not know', () => {
  it.each(['/gloves/specialist/nope/combos', '/knives/nope/vanilla/combos'])(
    '%s shows "Item not found" and sends no request',
    async (path) => {
      const api = fakeApi()
      renderSite(path, { api })
      expect(screen.getByText('Item not found')).toBeInTheDocument()
      await new Promise((done) => setTimeout(done, 20))
      expect(api.requests).toHaveLength(0)
    },
  )
})

describe('the cache', () => {
  it('shows a page again without a new request when coming back', async () => {
    const api = fakeApi()
    api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
    api.combos(RUBY_PATH, [combo('b', 9, KIMONO, KARAMBIT_RUBY)])
    const site = renderSite(MOGUL_PATH, { api })
    expect(await screen.findByText(ONE_M9)).toBeInTheDocument()

    site.navigate(RUBY_PATH)
    expect(await screen.findByText('Specialist Gloves | Crimson Kimono')).toBeInTheDocument()
    site.navigate(MOGUL_PATH)
    expect(await screen.findByText('M9 Bayonet | Urban Masked')).toBeInTheDocument()
    expect(screen.queryByText('Loading combos…')).toBeNull()
    expect(api.requests.map((r) => new URL(r.url).pathname)).toEqual([dataPath(MOGUL_PATH), dataPath(RUBY_PATH)])
  })

  it('asks again only once 5 minutes have passed', async () => {
    // Only the clock is faked: timers stay real for Testing Library's waits.
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const start = new Date('2026-11-04T12:00:00Z').getTime()
      vi.setSystemTime(start)
      const api = fakeApi()
      api.combos(MOGUL_PATH, [combo('a', 8, MOGUL, M9)])
      api.combos(RUBY_PATH, [combo('b', 9, KIMONO, KARAMBIT_RUBY)])
      const site = renderSite(MOGUL_PATH, { api })
      expect(await screen.findByText('M9 Bayonet | Urban Masked')).toBeInTheDocument()
      const mogulRequests = () => api.requests.filter((r) => r.url.endsWith(dataPath(MOGUL_PATH))).length

      site.navigate(RUBY_PATH)
      expect(await screen.findByText('Specialist Gloves | Crimson Kimono')).toBeInTheDocument()
      vi.setSystemTime(start + 4 * 60 * 1000 + 59 * 1000)
      site.navigate(MOGUL_PATH)
      expect(await screen.findByText('M9 Bayonet | Urban Masked')).toBeInTheDocument()
      await new Promise((done) => setTimeout(done, 20))
      expect(mogulRequests()).toBe(1)

      site.navigate(RUBY_PATH)
      expect(await screen.findByText('Specialist Gloves | Crimson Kimono')).toBeInTheDocument()
      vi.setSystemTime(start + 5 * 60 * 1000 + 1000)
      site.navigate(MOGUL_PATH)
      await waitFor(() => expect(mogulRequests()).toBe(2))
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not refetch on window focus', async () => {
    const { createQueryClient } = await import('@/api/queries')
    expect(createQueryClient().getDefaultOptions().queries?.refetchOnWindowFocus).toBe(false)
  })
})
