import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { combo, fakeApi, item, screenshotOf } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { VIEWER_ORIGIN, frame, frames, recordPosts, stubMatchMedia, stubWebGL2, viewer } from '@/test/viewer'
import { fieldsUrl, viewerUrl } from '@/viewer/params'
import { START } from '@/viewer/pair'
import { pairViewerCombo } from '@/viewer/viewerItems'

const START_NAME = 'Sport Gloves | Hedge Maze with Karambit | Vanilla'
const TOP_ID = '7ri1g73as5km'
const HEDGE_MAZE = item({
  type_slug: 'sport',
  type_name: 'Sport Gloves',
  finish_slug: 'hedge-maze',
  display_name: 'Hedge Maze',
  def_index: 5030,
  paint_index: 10038,
  float_min: 0.06,
  float_max: 0.8,
  float_from: 0.07,
  float_to: 0.15,
  seeds: [12, 40],
})
const VANILLA = item({
  type_slug: 'karambit',
  type_name: 'Karambit',
  finish_slug: 'vanilla',
  display_name: 'Vanilla',
  def_index: 507,
  paint_index: 0,
  float_min: null,
  float_max: null,
})
const TOP = combo(TOP_ID, 10, HEDGE_MAZE, VANILLA, null, screenshotOf(TOP_ID))

/** Home, with the starting pair in the library unless `library` is false. */
function home(path = '/', { library = true } = {}) {
  const api = fakeApi()
  api.counts(
    library
      ? { gloves: { sport: { 'hedge-maze': 19 } }, knives: { karambit: { vanilla: 1 } } }
      : { gloves: {}, knives: {} },
  )
  api.combos('/knives/karambit/vanilla/combos', [TOP])
  return renderSite(path, { api })
}

const playground = () => screen.getByRole('region', { name: 'Make your own combo' })
/** The playground's view, inside the home section's box. */
const windowElement = () => document.querySelector('[data-playground-view]') as HTMLElement
const isOpen = () => document.querySelector('[data-playground-view]') !== null
const inWindow = () => within(windowElement())
const chooser = (side: 'Gloves' | 'Knife') => inWindow().getByRole('button', { name: new RegExp(`^${side}: `) })
const picker = (name: 'Choose gloves' | 'Choose a knife') => inWindow().getByRole('region', { name })

async function openPlayground() {
  await act(async () => {
    fireEvent.click(within(playground()).getByRole('button', { name: 'Try it in 3D' }))
  })
  await waitFor(() => expect(frames()).toHaveLength(1))
}

/** Opens the playground and has the viewer draw the starting pair. */
async function drawnPlayground(path?: string, options?: { library?: boolean }) {
  stubWebGL2()
  const site = home(path, options)
  await openPlayground()
  viewer.ready2()
  viewer.loaded()
  return site
}

/** Chooses a finish in a side's picker: opens it, filters to the type and clicks the finish. */
async function choose(side: 'Gloves' | 'Knife', type: string, finish: string) {
  await userEvent.click(chooser(side))
  const panel = picker(side === 'Gloves' ? 'Choose gloves' : 'Choose a knife')
  await userEvent.click(within(panel).getByRole('button', { name: type }))
  await act(async () => {
    fireEvent.click(within(panel).getByRole('button', { name: `${type} | ${finish}` }))
  })
}

/** Waits for the load the window sends after a choice, and returns it. */
async function nextLoad(posts: ReturnType<typeof recordPosts>, count = 1) {
  await waitFor(() => expect(posts.messages().filter((m) => m.type === 'cs3d:load')).toHaveLength(count))
  return posts.last('cs3d:load') as { id: string; combo: Record<string, string>; map?: string }
}

beforeAll(async () => {
  await import('@/viewer/PlaygroundWindow')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the home section', () => {
  it('sits between the hero and About Us, with the picture, heading, line and button, and no pair name', () => {
    stubWebGL2()
    home()
    const section = playground()
    const headings = screen.getAllByRole('heading').map((h) => h.textContent)
    const at = headings.indexOf('Make your own combo')
    expect(at).toBeGreaterThan(headings.findIndex((h) => h?.startsWith('Find your')))
    expect(at).toBeLessThan(headings.indexOf('About Us'))
    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent('Make your own combo')
    expect(within(section).getByText('combo')).toHaveClass('text-accent')
    expect(section).toHaveTextContent('Any gloves, any knife, in 3D. Start from our top pair and change one at a time.')
    expect(section).not.toHaveTextContent(START_NAME)
    const image = section.querySelector('img')!
    expect(image).toHaveAttribute('alt', '')
    expect(image.getAttribute('srcset')!.split(', ').map((s) => s.split(' ')[1])).toEqual(['640w', '1280w', '1920w'])
    expect(image.getAttribute('srcset')).toMatch(/start-640\.webp 640w/)
    expect(image).toHaveAttribute('sizes')
    expect(image).toHaveAttribute('width', '1920')
    expect(image).toHaveAttribute('height', '1080')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(within(section).getByRole('button', { name: 'Try it in 3D' })).toBeInTheDocument()
  })

  it('asks for nothing before the button', () => {
    stubWebGL2()
    const { api } = home()
    expect(api.requests).toHaveLength(0)
    expect(frames()).toHaveLength(0)
  })

  it('says 3D needs WebGL2 instead of the button without it', () => {
    home()
    expect(within(playground()).queryByRole('button', { name: 'Try it in 3D' })).toBeNull()
    expect(playground()).toHaveTextContent('3D needs a browser with WebGL2.')
  })
})

describe('the playground view', () => {
  it('opens on the starting pair, drawn as its library combo, with the teaser until the first frame', async () => {
    stubWebGL2()
    home()
    await openPlayground()
    expect(windowElement()).toHaveAccessibleName(START_NAME)
    // No rating: a library combo's rests on its float and seed, not on the pair.
    expect(inWindow().queryByLabelText(/^Rating/)).toBeNull()
    expect(inWindow().getByRole('link', { name: 'In the library' })).toHaveAttribute(
      'href',
      `/knives/karambit/vanilla/combos#${TOP_ID}`,
    )
    expect(frame().getAttribute('src')).toBe(viewerUrl(VIEWER_ORIGIN, TOP))
    expect(windowElement().querySelector('[data-screenshot] img')?.getAttribute('srcset')).toMatch(/start-1920\.webp/)
    expect(chooser('Gloves')).toHaveAccessibleName('Gloves: Sport Gloves | Hedge Maze')
    expect(chooser('Knife')).toHaveAccessibleName('Knife: Karambit | Vanilla')
    expect(chooser('Gloves')).toBeDisabled()
    viewer.ready2()
    viewer.loaded()
    expect(chooser('Gloves')).toBeEnabled()
  })

  it('plays in the section\'s own box, with no dialog, and Close brings the teaser back', async () => {
    stubWebGL2()
    home()
    await openPlayground()
    expect(document.querySelector('dialog')).toBeNull()
    expect(playground()).toContainElement(windowElement())
    expect(playground()).toContainElement(frame())
    expect(within(playground()).queryByRole('button', { name: 'Try it in 3D' })).toBeNull()
    expect(document.documentElement.style.overflow).toBe('')
    expect(windowElement()).toHaveAccessibleName(START_NAME)
    // Named for screen readers only.
    expect(inWindow().getByRole('heading', { level: 3 })).toHaveTextContent(START_NAME)
    expect(inWindow().getByRole('heading', { level: 3 })).toHaveClass('sr-only')
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    expect(isOpen()).toBe(false)
    expect(frames()).toHaveLength(0)
    expect(within(playground()).getByRole('button', { name: 'Try it in 3D' })).toBeInTheDocument()
  })

  it('draws the starting pair at the lowest float with no seed when it is not in the library', async () => {
    stubWebGL2()
    home('/', { library: false })
    await openPlayground()
    expect(frame().getAttribute('src')).toBe(fieldsUrl(VIEWER_ORIGIN, pairViewerCombo(START)!))
    expect(inWindow().queryByLabelText(/^Rating/)).toBeNull()
    expect(inWindow().queryByRole('link', { name: 'In the library' })).toBeNull()
  })

  it('starts on the starting pair again after a swap', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    await choose('Gloves', 'Moto Gloves', 'Spearmint')
    const load = await nextLoad(posts)
    viewer.loaded(load.id)
    expect(windowElement()).toHaveAccessibleName('Moto Gloves | Spearmint with Karambit | Vanilla')
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    expect(isOpen()).toBe(false)
    await openPlayground()
    expect(windowElement()).toHaveAccessibleName(START_NAME)
    expect(frame().getAttribute('src')).toBe(viewerUrl(VIEWER_ORIGIN, TOP))
  })

  it('leaves the address alone, so a reload starts from the teaser', async () => {
    stubWebGL2()
    const site = home()
    await openPlayground()
    expect(site.url()).toBe('/')
  })

  it('drops ?3d= from an old link and shows the teaser, with no request or iframe', async () => {
    stubWebGL2()
    const site = home('/?3d=1')
    await waitFor(() => expect(site.url()).toBe('/'))
    expect(isOpen()).toBe(false)
    expect(within(playground()).getByRole('button', { name: 'Try it in 3D' })).toBeInTheDocument()
    expect(frames()).toHaveLength(0)
    expect(site.api.requests).toHaveLength(0)
  })

  it('moves the page for no focus: opening, a picker and its close', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    await drawnPlayground()
    // fireEvent, which focuses nothing itself: only the page's own focus calls are counted.
    act(() => {
      fireEvent.click(chooser('Gloves'))
    })
    expect(within(picker('Choose gloves')).getByRole('searchbox')).toHaveFocus()
    act(() => {
      fireEvent.keyDown(within(picker('Choose gloves')).getByRole('searchbox'), { key: 'Escape' })
    })
    expect(chooser('Gloves')).toHaveFocus()
    expect(focus.mock.calls.length).toBeGreaterThan(0)
    for (const [options] of focus.mock.calls) expect(options).toEqual({ preventScroll: true })
    expect(scrollIntoView).not.toHaveBeenCalled()
    focus.mockRestore()
  })

  it('warns on a phone that each new knife or gloves downloads more', async () => {
    stubWebGL2()
    stubMatchMedia((query) => query.includes('max-width: 767px'))
    home()
    await act(async () => {
      fireEvent.click(within(playground()).getByRole('button', { name: 'Try it in 3D' }))
    })
    expect(
      await screen.findByText('The 3D view downloads about 34 MB, and more for each knife or gloves you try.'),
    ).toBeInTheDocument()
    expect(frames()).toHaveLength(0)
    vi.unstubAllGlobals()
  })

})

describe('choosing', () => {
  it('searches and filters the gloves, and loads a choice in the same iframe', async () => {
    await drawnPlayground('/', { library: false })
    const iframe = frame()
    const posts = recordPosts()
    await userEvent.click(chooser('Gloves'))
    const panel = picker('Choose gloves')
    const finishes = () =>
      within(panel)
        .getAllByRole('button', { name: / \| / })
        .map((b) => b.getAttribute('aria-label'))
    await userEvent.type(within(panel).getByRole('searchbox', { name: 'Search gloves' }), 'hydra')
    expect(finishes().length).toBeGreaterThan(0)
    expect(finishes().every((name) => name!.startsWith('Hydra Gloves | '))).toBe(true)
    await userEvent.clear(within(panel).getByRole('searchbox'))
    await userEvent.click(within(panel).getByRole('button', { name: 'Moto Gloves' }))
    expect(finishes().every((name) => name!.startsWith('Moto Gloves | '))).toBe(true)
    await act(async () => {
      fireEvent.click(within(panel).getByRole('button', { name: 'Moto Gloves | Spearmint' }))
    })
    expect(inWindow().queryByRole('region', { name: 'Choose gloves' })).toBeNull()
    const load = await nextLoad(posts)
    expect(frame()).toBe(iframe)
    const moto = pairViewerCombo({ ...START, gloves: { type: 'moto', finish: 'spearmint' } })!
    expect(load.combo).toMatchObject({ gloves: moto.gloves, gloves_paint: moto.gloves_paint, gloves_float: moto.gloves_float })
    expect(load.combo).not.toHaveProperty('gloves_seed')
    expect(inWindow().getByText('Loading the gloves…')).toBeInTheDocument()
    expect(chooser('Gloves')).toBeDisabled()
    expect(chooser('Knife')).toBeDisabled()
    expect(windowElement()).toHaveAccessibleName(START_NAME)
    viewer.loaded(load.id)
    expect(windowElement()).toHaveAccessibleName('Moto Gloves | Spearmint with Karambit | Vanilla')
    expect(chooser('Gloves')).toBeEnabled()
  })

  it('allows no second choice while a swap loads, and reads only the latest load’s events', async () => {
    await drawnPlayground('/', { library: false })
    const posts = recordPosts()
    await choose('Knife', 'Butterfly Knife', 'Vanilla')
    const load = await nextLoad(posts)
    expect(chooser('Gloves')).toBeDisabled()
    expect(chooser('Knife')).toBeDisabled()
    // An event of the first draw, not of this load, changes nothing.
    viewer.loaded(null)
    expect(windowElement()).toHaveAccessibleName(START_NAME)
    expect(inWindow().getByText('Loading the knife…')).toBeInTheDocument()
    viewer.loaded(load.id)
    expect(windowElement()).toHaveAccessibleName('Sport Gloves | Hedge Maze with Butterfly Knife | Vanilla')
    expect(posts.messages().filter((m) => m.type === 'cs3d:load')).toHaveLength(1)
  })

  it('picks the first match on Enter', async () => {
    await drawnPlayground('/', { library: false })
    const posts = recordPosts()
    await userEvent.click(chooser('Gloves'))
    await userEvent.type(within(picker('Choose gloves')).getByRole('searchbox'), 'hydra emerald{Enter}')
    await nextLoad(posts)
    expect(inWindow().queryByRole('region', { name: 'Choose gloves' })).toBeNull()
  })

  it('keeps the visitor’s map and agent in the load', async () => {
    await drawnPlayground('/', { library: false })
    const posts = recordPosts()
    await userEvent.click(inWindow().getByRole('button', { name: /^Agent/ }))
    await userEvent.click(inWindow().getAllByRole('option', { name: /Bloody Darryl/ })[0])
    const agent = await nextLoad(posts)
    viewer.loaded(agent.id)
    await choose('Knife', 'Butterfly Knife', 'Vanilla')
    const load = await nextLoad(posts, 2)
    expect(load.combo.agent).toBe('4613')
    expect(load.combo).toMatchObject({ knife: '515', knife_paint: '0' })
    expect(load.combo).not.toHaveProperty('knife_float')
    expect(load.combo).not.toHaveProperty('knife_seed')
    expect(inWindow().getByText('Loading the knife…')).toBeInTheDocument()
  })

  it('draws a library pair with its card’s float and seed, and links to it without its rating', async () => {
    stubWebGL2()
    const api = fakeApi()
    const crimson = item({ type_slug: 'sport', finish_slug: 'vice', def_index: 5030, paint_index: 10048, float_from: 0.2, seeds: [7] })
    api.counts({ gloves: { sport: { vice: 1 } }, knives: { karambit: { vanilla: 1 } } })
    const vice = combo('v00000000001', 9.1, crimson, VANILLA)
    api.combos('/gloves/sport/vice/combos', [vice])
    renderSite('/', { api })
    await openPlayground()
    viewer.ready2()
    viewer.loaded()
    const posts = recordPosts()
    await choose('Gloves', 'Sport Gloves', 'Vice')
    const load = await nextLoad(posts)
    expect(load.combo).toMatchObject({ gloves_float: '0.2', gloves_seed: '7' })
    viewer.loaded(load.id)
    expect(inWindow().queryByLabelText(/^Rating/)).toBeNull()
    expect(inWindow().getByRole('link', { name: 'In the library' })).toHaveAttribute('href', '/gloves/sport/vice/combos#v00000000001')
  })

  it('closes a picker on Escape, gives the focus back, and keeps the view open', async () => {
    await drawnPlayground()
    await userEvent.click(chooser('Knife'))
    expect(picker('Choose a knife')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(inWindow().queryByRole('region', { name: 'Choose a knife' })).toBeNull()
    expect(isOpen()).toBe(true)
    expect(chooser('Knife')).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(isOpen()).toBe(true)
  })

  it('marks the current finish, and closes the picker with its button or a click outside it', async () => {
    await drawnPlayground()
    await userEvent.click(chooser('Gloves'))
    expect(within(picker('Choose gloves')).getByRole('button', { name: 'Sport Gloves | Hedge Maze' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await userEvent.click(within(picker('Choose gloves')).getByRole('button', { name: 'Close gloves' }))
    expect(inWindow().queryByRole('region', { name: 'Choose gloves' })).toBeNull()
    await userEvent.click(chooser('Gloves'))
    await userEvent.click(inWindow().getByRole('heading', { name: START_NAME }))
    expect(inWindow().queryByRole('region', { name: 'Choose gloves' })).toBeNull()
  })
})

describe('a pair that fails', () => {
  it('says so, keeps the choices, marks the finish and loads the next choice', async () => {
    await drawnPlayground('/', { library: false })
    const posts = recordPosts()
    await choose('Knife', 'Karambit', 'Fade')
    const load = await nextLoad(posts)
    viewer.error('unknown-knife-finish', false, 'From the viewer.', { id: load.id })
    expect(inWindow().getByText("This pair couldn't be drawn.", { ignore: '.sr-only' })).toBeInTheDocument()
    expect(chooser('Knife')).toBeEnabled()
    await userEvent.click(chooser('Knife'))
    const fade = within(picker('Choose a knife')).getByRole('button', { name: 'Karambit | Fade' })
    expect(fade).toHaveTextContent('Not in 3D yet')
    expect(fade).toBeDisabled()
    await act(async () => {
      fireEvent.click(within(picker('Choose a knife')).getByRole('button', { name: 'Karambit | Doppler (Ruby)' }))
    })
    await waitFor(() => expect(frames()).toHaveLength(1))
    const ruby = pairViewerCombo({ ...START, knife: { type: 'karambit', finish: 'doppler-ruby' } })!
    await waitFor(() => expect(frame().getAttribute('src')).toBe(fieldsUrl(VIEWER_ORIGIN, ruby)))
    expect(inWindow().getByText('Loading 3D view…')).toBeInTheDocument()
  })
})

describe('the library link', () => {
  it('scrolls its card into view once the combos page has loaded', async () => {
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    const api = fakeApi()
    api.combos('/knives/karambit/vanilla/combos', [combo('x00000000001', 9, item({ type_slug: 'moto', finish_slug: 'polygon' }), VANILLA), TOP])
    renderSite(`/knives/karambit/vanilla/combos#${TOP_ID}`, { api })
    await screen.findAllByRole('article')
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled())
    expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById(TOP_ID))
    expect((scrollIntoView.mock.contexts[0] as HTMLElement).tagName).toBe('ARTICLE')
  })
})
