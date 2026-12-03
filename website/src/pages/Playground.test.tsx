import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { combo, fakeApi, item, screenshotOf } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { VIEWER_ORIGIN, frame, frames, recordPosts, stubMatchMedia, stubWebGL2, viewer } from '@/test/viewer'
import { fieldsUrl } from '@/viewer/params'
import { copyUrl, pictureUrl } from '@/api/images'
import { START, lookUp } from '@/viewer/pair'
import { pairViewerCombo } from '@/viewer/viewerItems'
import seeds from '@/data/pattern-seeds.json'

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

/** Home, with the starting pair published as a combo whose card has its own float and seeds: the
 * playground reads none of it. */
function home(path = '/') {
  const api = fakeApi()
  api.counts({ gloves: { sport: { 'hedge-maze': 19 } }, knives: { karambit: { vanilla: 1 } } })
  api.combos('/knives/karambit/vanilla/combos', [TOP])
  return renderSite(path, { api })
}

/** The starting pair's fields: each lowest float, no seed. */
const START_FIELDS = () => pairViewerCombo(START)!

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
async function drawnPlayground(path?: string) {
  stubWebGL2()
  const site = home(path)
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
  it('opens on the starting pair at each lowest float with no seed, with the teaser until the first frame', async () => {
    stubWebGL2()
    home()
    await openPlayground()
    expect(windowElement()).toHaveAccessibleName(START_NAME)
    // Not its card's float and seeds, no rating and no link: the library isn't looked at.
    expect(frame().getAttribute('src')).toBe(fieldsUrl(VIEWER_ORIGIN, START_FIELDS()))
    expect(inWindow().queryByLabelText(/^Rating/)).toBeNull()
    expect(inWindow().queryByRole('link')).toBeNull()
    expect(inWindow().queryByText('In the library')).toBeNull()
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

  it('reads no combo counts or finish data file, from opening to several swaps', async () => {
    const { api } = await drawnPlayground()
    const posts = recordPosts()
    await choose('Gloves', 'Moto Gloves', 'Spearmint')
    viewer.loaded((await nextLoad(posts)).id)
    await choose('Knife', 'Butterfly Knife', 'Vanilla')
    viewer.loaded((await nextLoad(posts, 2)).id)
    expect(api.requests).toEqual([])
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
    expect(frame().getAttribute('src')).toBe(fieldsUrl(VIEWER_ORIGIN, START_FIELDS()))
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
    await drawnPlayground()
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
    await drawnPlayground()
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
    await drawnPlayground()
    const posts = recordPosts()
    await userEvent.click(chooser('Gloves'))
    await userEvent.type(within(picker('Choose gloves')).getByRole('searchbox'), 'hydra emerald{Enter}')
    await nextLoad(posts)
    expect(inWindow().queryByRole('region', { name: 'Choose gloves' })).toBeNull()
  })

  it('keeps the visitor’s map and agent in the load', async () => {
    await drawnPlayground()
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

  it('draws a published pair at each lowest float with no seed, with no link or rating', async () => {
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
    expect(load.combo).toMatchObject({ gloves: '5030', gloves_float: '0.06' })
    expect(load.combo).not.toHaveProperty('gloves_seed')
    viewer.loaded(load.id)
    expect(inWindow().queryByLabelText(/^Rating/)).toBeNull()
    expect(inWindow().queryByRole('link')).toBeNull()
    expect(api.requests).toEqual([])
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
    await drawnPlayground()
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

describe('a combo’s address on its combos page', () => {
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

/** Text shown, not its copy in a screen reader announcement. */
const VISIBLE = { ignore: '.sr-only' }

describe('the teaser until the first frame', () => {
  const slot = () => playground().querySelector('[data-teaser-slot]') as HTMLElement
  const inSlot = () => within(slot())
  const teaser = () => playground().querySelector('[data-teaser]')
  const tryIt = () => within(playground()).getByRole('button', { name: 'Try it in 3D' })

  async function click(button: HTMLElement) {
    await act(async () => {
      fireEvent.click(button)
    })
  }

  it('sits the button lower than before', () => {
    stubWebGL2()
    home()
    expect(tryIt()).toHaveClass('mt-6', 'md:mt-10')
    expect(tryIt()).not.toHaveClass('mt-4', 'md:mt-6')
  })

  it('puts the loader in the button’s place, loads the view under the teaser, and shows it at the first frame', async () => {
    stubWebGL2()
    home()
    // From the click on: the page itself scrolls to the top when it opens.
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    await click(tryIt())
    await waitFor(() => expect(frames()).toHaveLength(1))
    // The teaser stays as it was, with the loader where the button was.
    expect(teaser()).toBeInTheDocument()
    expect(within(playground()).getByRole('heading', { level: 2 })).not.toHaveClass('sr-only')
    expect(playground()).toHaveTextContent('Any gloves, any knife, in 3D.')
    expect(slot()).toHaveClass('mt-6', 'md:mt-10', 'min-h-11')
    expect(inSlot().getByRole('progressbar', { name: '3D view download' })).toBeInTheDocument()
    expect(inSlot().getByText('Loading 3D view…')).toBeInTheDocument()
    expect(inSlot().queryByRole('button')).toBeNull()
    expect(slot().querySelector('img')).toBeNull()
    expect(slot()).not.toHaveTextContent(START_NAME)
    expect(slot()).toHaveFocus()
    expect(within(teaser() as HTMLElement).getByRole('status')).toHaveTextContent('Loading 3D view')
    // The view loads in the section, under the teaser, out of reach.
    expect(playground()).toContainElement(windowElement())
    expect(windowElement().closest('[inert]')).not.toBeNull()
    expect(playground()).toContainElement(frame())
    viewer.ready2()
    viewer.progress(1, 4)
    expect(inSlot().getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
    const iframe = frame()
    viewer.loaded()
    expect(teaser()).toBeNull()
    expect(windowElement().closest('[inert]')).toBeNull()
    expect(frame()).toBe(iframe)
    expect(windowElement()).toHaveFocus()
    // The view shows its first frame at once: the teaser held the loader.
    expect(windowElement().querySelector('[data-screenshot]')).toBeNull()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(scrollIntoView).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('warns on a phone in the button’s place, and loads nothing before Load 3D view', async () => {
    stubWebGL2()
    stubMatchMedia((query) => query.includes('max-width: 767px'))
    home()
    await click(tryIt())
    expect(inSlot().getByText('The 3D view downloads about 34 MB, and more for each knife or gloves you try.')).toBeInTheDocument()
    expect(inSlot().getByRole('button', { name: 'Load 3D view' })).toHaveFocus()
    expect(frames()).toHaveLength(0)
    expect(isOpen()).toBe(false)
    expect(document.body.innerHTML).not.toContain(VIEWER_ORIGIN)
    await userEvent.click(inSlot().getByRole('button', { name: 'Cancel' }))
    expect(tryIt()).toBeInTheDocument()
    await click(tryIt())
    await userEvent.click(inSlot().getByRole('button', { name: 'Load 3D view' }))
    await waitFor(() => expect(frames()).toHaveLength(1))
    expect(inSlot().getByRole('progressbar')).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('shows a first-load failure in the button’s place, with Try again opening a new iframe', async () => {
    stubWebGL2()
    home()
    await click(tryIt())
    await waitFor(() => expect(frames()).toHaveLength(1))
    const first = frame()
    viewer.ready2()
    viewer.error('assets-unavailable', true)
    expect(teaser()).toBeInTheDocument()
    expect(inSlot().getByText('The 3D view could not be loaded.', VISIBLE)).toBeInTheDocument()
    expect(within(teaser() as HTMLElement).getByRole('status')).toHaveTextContent('The 3D view could not be loaded.')
    expect(inSlot().getByRole('button', { name: 'Try again' })).toHaveFocus()
    await click(inSlot().getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(frames()).toHaveLength(1))
    expect(frame()).not.toBe(first)
    expect(inSlot().getByRole('progressbar')).toBeInTheDocument()
  })

  it('keeps a first-load failure that Try again can’t help in the button’s place', async () => {
    stubWebGL2()
    home()
    await click(tryIt())
    await waitFor(() => expect(frames()).toHaveLength(1))
    viewer.error('unknown-knife-finish', false)
    expect(inSlot().getByText("This pair couldn't be drawn.", VISIBLE)).toBeInTheDocument()
    expect(inSlot().queryByRole('button')).toBeNull()
    expect(within(playground()).queryByRole('button', { name: 'Try it in 3D' })).toBeNull()
  })

  it('gives its buttons their hover look on keyboard focus, with no ring', async () => {
    stubWebGL2()
    stubMatchMedia((query) => query.includes('max-width: 767px'))
    home()
    await click(tryIt())
    const buttons = [inSlot().getByRole('button', { name: 'Load 3D view' }), inSlot().getByRole('button', { name: 'Cancel' })]
    await userEvent.click(buttons[0])
    await waitFor(() => expect(frames()).toHaveLength(1))
    viewer.ready2()
    viewer.error('assets-unavailable', true)
    buttons.push(inSlot().getByRole('button', { name: 'Try again' }))
    for (const button of buttons) {
      const classes = button.className.split(/\s+/)
      expect(classes.filter((c) => /(^|:)(outline|ring)/.test(c))).toEqual([])
      const hover = classes.filter((c) => c.startsWith('hover:')).map((c) => c.slice('hover:'.length))
      const focus = classes.filter((c) => c.startsWith('focus-visible:')).map((c) => c.slice('focus-visible:'.length))
      expect(hover.length).toBeGreaterThan(0)
      expect(focus).toEqual(hover)
    }
    vi.unstubAllGlobals()
  })
})

describe('loads after the first frame', () => {
  it('shows the full loader inside the view while it recovers', async () => {
    await drawnPlayground()
    viewer.recovering()
    const layer = windowElement().querySelector('[data-screenshot]') as HTMLElement
    expect(layer.querySelector('[data-backdrop]')).toBeInTheDocument()
    expect(layer.querySelectorAll('[data-finish]')).toHaveLength(2)
    expect(within(layer).getByText(START_NAME)).toBeInTheDocument()
    expect(within(layer).getByRole('progressbar')).toBeInTheDocument()
    expect(within(layer).getByText('Loading 3D view…')).toBeInTheDocument()
    expect(playground().querySelector('[data-teaser]')).toBeNull()
  })

  it('shows the new pair’s pictures and name over the last frame for a swap', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    await choose('Knife', 'Butterfly Knife', 'Vanilla')
    await nextLoad(posts)
    const loader = windowElement().querySelector('[data-change-loader]') as HTMLElement
    const butterfly = lookUp('knives', { type: 'butterfly', finish: 'vanilla' })!.finish
    const sources = Array.from(loader.querySelectorAll('[data-finish] img')).map((img) => img.getAttribute('src'))
    expect(sources[1]).toBe(copyUrl(butterfly.image_key) ?? pictureUrl(butterfly.image))
    expect(within(loader).getByText('Sport Gloves | Hedge Maze with Butterfly Knife | Vanilla')).toBeInTheDocument()
    expect(within(loader).getByText('Loading the knife…')).toBeInTheDocument()
  })
})

type Load = { id: string; combo: Record<string, string>; map?: string }
type Side = 'Gloves' | 'Knife'
const loadsOf = (posts: ReturnType<typeof recordPosts>) =>
  posts.messages().filter((m) => m.type === 'cs3d:load') as unknown as Load[]
const lookToggle = (side: Side) => inWindow().queryByRole('button', { name: `${side} wear and pattern` })
const lookPanel = (side: Side) => inWindow().queryByRole('region', { name: `${side} wear and pattern` })
const inPanel = (side: Side) => within(lookPanel(side)!)
const slider = (side: Side) => inPanel(side).getByRole('slider', { name: `${side} float` })
const seedField = (side: Side) => inPanel(side).getByRole('textbox', { name: `${side} pattern seed` })
const changeLoader = () => windowElement().querySelector('[data-change-loader]') as HTMLElement | null

/** Drags the slider to a value and lets go. */
function release(side: Side, ...values: string[]) {
  fireEvent.pointerDown(slider(side))
  for (const value of values) fireEvent.change(slider(side), { target: { value } })
  fireEvent.pointerUp(document)
}

function openLook(side: Side) {
  act(() => {
    fireEvent.click(lookToggle(side)!)
  })
}

/** The playground drawn, with the knife swapped to a Karambit finish and drawn. */
async function withKarambit(finish: string, posts: ReturnType<typeof recordPosts>) {
  const before = loadsOf(posts).length
  await choose('Knife', 'Karambit', finish)
  const load = await nextLoad(posts, before + 1)
  viewer.loaded(load.id)
  return load
}

const fakeTimers = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

describe('wear and pattern', () => {
  it('has a button on each choice’s outer side, none for a Vanilla knife', async () => {
    await drawnPlayground()
    const gloves = lookToggle('Gloves')!
    expect(gloves).toHaveClass('min-h-11', 'min-w-11')
    expect(gloves.compareDocumentPosition(chooser('Gloves')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(lookToggle('Knife')).toBeNull()
    await withKarambit('Case Hardened', recordPosts())
    const knife = lookToggle('Knife')!
    expect(knife).toHaveClass('min-h-11', 'min-w-11')
    expect(chooser('Knife').compareDocumentPosition(knife) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('leaves the choices’ finish pictures out on a phone, so their names have room', async () => {
    await drawnPlayground()
    for (const side of ['Gloves', 'Knife'] as const) {
      const picture = chooser(side).querySelector('img')!
      expect(picture).toHaveClass('hidden', 'roomy:block')
    }
  })

  it('opens its panel under the choices, outside the view, and closes it with its button or Escape', async () => {
    await drawnPlayground()
    expect(lookToggle('Gloves')).toHaveAttribute('aria-expanded', 'false')
    openLook('Gloves')
    const panel = lookPanel('Gloves')!
    expect(lookToggle('Gloves')).toHaveAttribute('aria-expanded', 'true')
    expect(panel.closest('.viewer-window-view')).toBeNull()
    expect(chooser('Gloves').compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const inspect = inWindow().getByRole('button', { name: /^Inspect/ })
    expect(panel.compareDocumentPosition(inspect) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    openLook('Gloves')
    expect(lookPanel('Gloves')).toBeNull()
    openLook('Gloves')
    act(() => {
      fireEvent.keyDown(slider('Gloves'), { key: 'Escape' })
    })
    expect(lookPanel('Gloves')).toBeNull()
    expect(lookToggle('Gloves')).toHaveFocus()
    expect(isOpen()).toBe(true)
  })

  it('never shows with a picker, and shows one side at a time', async () => {
    await drawnPlayground()
    await withKarambit('Case Hardened', recordPosts())
    openLook('Gloves')
    await userEvent.click(chooser('Knife'))
    expect(lookPanel('Gloves')).toBeNull()
    expect(picker('Choose a knife')).toBeInTheDocument()
    openLook('Gloves')
    expect(inWindow().queryByRole('region', { name: 'Choose a knife' })).toBeNull()
    openLook('Knife')
    expect(lookPanel('Gloves')).toBeNull()
    expect(lookPanel('Knife')).toBeInTheDocument()
  })

  it('offers the wear names the range reaches, each set to the middle of its band', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    expect(slider('Gloves')).toHaveAttribute('min', '0.06')
    expect(slider('Gloves')).toHaveAttribute('max', '0.8')
    expect(slider('Gloves')).toHaveAttribute('step', '0.001')
    const wears = () =>
      within(inPanel('Gloves').getByRole('group', { name: 'Wear' }))
        .getAllByRole('button')
        .map((b) => `${b.textContent} ${b.getAttribute('aria-label')}`)
    expect(wears()).toEqual([
      'FN Factory New',
      'MW Minimal Wear',
      'FT Field-Tested',
      'WW Well-Worn',
      'BS Battle-Scarred',
    ])
    expect(inPanel('Gloves').getByRole('button', { name: 'Factory New' })).toHaveAttribute('aria-pressed', 'true')
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Battle-Scarred' }))
    })
    expect(loadsOf(posts)).toHaveLength(1)
    expect(loadsOf(posts)[0].combo.gloves_float).toBe('0.625')
    expect(inPanel('Gloves').getByRole('button', { name: 'Battle-Scarred' })).toHaveAttribute('aria-pressed', 'true')
    viewer.loaded(loadsOf(posts)[0].id)
    await withKarambit('Fade', posts)
    openLook('Knife')
    const knifeWears = within(inPanel('Knife').getByRole('group', { name: 'Wear' })).getAllByRole('button')
    expect(knifeWears.map((b) => b.getAttribute('aria-label'))).toEqual(['Factory New', 'Minimal Wear'])
    await withKarambit('Rust Coat', posts)
    openLook('Knife')
    const rustWears = within(inPanel('Knife').getByRole('group', { name: 'Wear' })).getAllByRole('button')
    expect(rustWears.map((b) => b.getAttribute('aria-label'))).toEqual(['Well-Worn', 'Battle-Scarred'])
  })

  it('shows the float with three decimals and its wear name', async () => {
    await drawnPlayground()
    openLook('Gloves')
    expect(inPanel('Gloves').getByText('0.060 · Factory New')).toBeInTheDocument()
    release('Gloves', '0.15')
    expect(inPanel('Gloves').getByText('0.150 · Field-Tested')).toBeInTheDocument()
    expect(slider('Gloves')).toHaveAttribute('aria-valuetext', '0.150, Field-Tested')
  })

  it('draws the slider’s float on release only, in the same iframe with the visitor’s agent', async () => {
    await drawnPlayground()
    const iframe = frame()
    const posts = recordPosts()
    await userEvent.click(inWindow().getByRole('button', { name: /^Agent/ }))
    await userEvent.click(inWindow().getAllByRole('option', { name: /Bloody Darryl/ })[0])
    viewer.loaded((await nextLoad(posts)).id)
    openLook('Gloves')
    fireEvent.pointerDown(slider('Gloves'))
    fireEvent.change(slider('Gloves'), { target: { value: '0.3' } })
    fireEvent.change(slider('Gloves'), { target: { value: '0.42' } })
    expect(loadsOf(posts)).toHaveLength(1)
    // The readout follows the drag.
    expect(inPanel('Gloves').getByText('0.420 · Well-Worn')).toBeInTheDocument()
    act(() => {
      fireEvent.pointerUp(document)
    })
    expect(loadsOf(posts)).toHaveLength(2)
    expect(frame()).toBe(iframe)
    // Only the float changes: the knife, the gloves' finish and the agent stay.
    const fields = Object.entries({ ...START_FIELDS(), gloves_float: '0.42' }).filter(([, value]) => value !== undefined)
    expect(loadsOf(posts)[1].combo).toEqual({ ...Object.fromEntries(fields), agent: '4613' })
  })

  it('draws keyboard steps on the slider 400 ms after the last key', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    fakeTimers()
    for (const value of ['0.061', '0.062', '0.063']) fireEvent.change(slider('Gloves'), { target: { value } })
    act(() => {
      vi.advanceTimersByTime(399)
    })
    expect(loadsOf(posts)).toHaveLength(0)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(loadsOf(posts)).toHaveLength(1)
    expect(loadsOf(posts)[0].combo.gloves_float).toBe('0.063')
  })

  it('takes a typed seed from 0 to 1000, and never sends a seed of 0', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    const type = (text: string, how: 'Enter' | 'blur') => {
      fireEvent.change(seedField('Gloves'), { target: { value: text } })
      if (how === 'Enter') fireEvent.keyDown(seedField('Gloves'), { key: 'Enter' })
      else fireEvent.blur(seedField('Gloves'))
      const last = loadsOf(posts).at(-1)
      if (last) viewer.loaded(last.id)
    }
    expect(seedField('Gloves')).toHaveValue('0')
    expect(seedField('Gloves')).toHaveAttribute('inputmode', 'numeric')
    type('1500', 'Enter')
    expect(loadsOf(posts).at(-1)!.combo.gloves_seed).toBe('1000')
    expect(seedField('Gloves')).toHaveValue('1000')
    type('-3', 'blur')
    expect(loadsOf(posts)).toHaveLength(2)
    expect(loadsOf(posts).at(-1)!.combo).not.toHaveProperty('gloves_seed')
    expect(seedField('Gloves')).toHaveValue('0')
    type('12.6', 'Enter')
    expect(loadsOf(posts).at(-1)!.combo.gloves_seed).toBe('13')
    type('', 'Enter')
    expect(seedField('Gloves')).toHaveValue('13')
    type('abc', 'blur')
    expect(seedField('Gloves')).toHaveValue('13')
    type('13', 'Enter')
    expect(loadsOf(posts)).toHaveLength(3)
  })

  it('steps the seed with − and +, drawn 300 ms after the last press', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    fakeTimers()
    const plus = inPanel('Gloves').getByRole('button', { name: 'Next pattern' })
    for (let i = 0; i < 3; i++) fireEvent.click(plus)
    expect(seedField('Gloves')).toHaveValue('3')
    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(loadsOf(posts)).toHaveLength(0)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(loadsOf(posts)).toHaveLength(1)
    expect(loadsOf(posts)[0].combo.gloves_seed).toBe('3')
    viewer.loaded(loadsOf(posts)[0].id)
    const minus = inPanel('Gloves').getByRole('button', { name: 'Previous pattern' })
    for (let i = 0; i < 5; i++) fireEvent.click(minus)
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(seedField('Gloves')).toHaveValue('0')
    expect(loadsOf(posts).at(-1)!.combo).not.toHaveProperty('gloves_seed')
  })

  it('picks a random seed other than the current one, at once', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Random pattern' }))
    })
    vi.mocked(Math.random).mockRestore()
    expect(loadsOf(posts)).toHaveLength(1)
    expect(loadsOf(posts)[0].combo.gloves_seed).toBe('501')
    expect(seedField('Gloves')).toHaveValue('501')
  })

  it('offers the knife’s named patterns, and none for gloves', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    await withKarambit('Case Hardened', posts)
    openLook('Knife')
    const named = within(inPanel('Knife').getByRole('group', { name: 'Named patterns' })).getAllByRole('button')
    expect(named.map((b) => b.textContent)).toEqual(
      seeds.knives['case-hardened'].karambit.map(([name, seed]) => `${name} · ${seed}`),
    )
    act(() => {
      fireEvent.click(inPanel('Knife').getByRole('button', { name: 'Blue Gem · 387' }))
    })
    expect(loadsOf(posts).at(-1)!.combo.knife_seed).toBe('387')
    expect(inPanel('Knife').getByRole('button', { name: 'Blue Gem · 387' })).toHaveAttribute('aria-pressed', 'true')
    openLook('Gloves')
    expect(inPanel('Gloves').queryByRole('group', { name: 'Named patterns' })).toBeNull()
  })

  it('says what loads, from 600 ms; swaps keep 250 ms', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    release('Gloves', '0.3')
    expect(within(changeLoader()!).getByText('Loading the wear…')).toBeInTheDocument()
    expect(changeLoader()).toHaveClass('[animation:change-loader-in_150ms_ease-out_600ms_both]')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Random pattern' }))
    })
    expect(within(changeLoader()!).getByText('Loading the pattern…')).toBeInTheDocument()
    expect(changeLoader()).toHaveClass('[animation:change-loader-in_150ms_ease-out_600ms_both]')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    await choose('Knife', 'Karambit', 'Fade')
    await nextLoad(posts, 3)
    expect(within(changeLoader()!).getByText('Loading the knife…')).toBeInTheDocument()
    expect(changeLoader()).toHaveClass('[animation:change-loader-in_150ms_ease-out_250ms_both]')
  })

  it('stays usable while its own change loads, and waits during a swap', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    release('Gloves', '0.3')
    expect(slider('Gloves')).toBeEnabled()
    expect(chooser('Gloves')).toBeDisabled()
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Battle-Scarred' }))
    })
    expect(loadsOf(posts)).toHaveLength(2)
    // The first load's events change nothing: the newer one supersedes it.
    viewer.loaded(loadsOf(posts)[0].id)
    expect(changeLoader()).toHaveAttribute('data-change-loader')
    expect(within(changeLoader()!).getByText('Loading the wear…')).toBeInTheDocument()
    viewer.loaded(loadsOf(posts)[1].id)
    expect(chooser('Gloves')).toBeEnabled()
    await choose('Knife', 'Karambit', 'Fade')
    await nextLoad(posts, 3)
    openLook('Gloves')
    expect(slider('Gloves')).toBeDisabled()
    expect(seedField('Gloves')).toBeDisabled()
  })

  it('resets an item to its lowest float and seed 0', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    release('Gloves', '0.5')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    fireEvent.change(seedField('Gloves'), { target: { value: '77' } })
    fireEvent.keyDown(seedField('Gloves'), { key: 'Enter' })
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Reset' }))
    })
    const reset = loadsOf(posts).at(-1)!.combo
    expect(reset.gloves_float).toBe('0.06')
    expect(reset).not.toHaveProperty('gloves_seed')
    expect(within(changeLoader()!).getByText('Loading the gloves…')).toBeInTheDocument()
  })

  it('carries the float over a swap, clamped, and resets the seed', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    openLook('Gloves')
    release('Gloves', '0.7')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    fireEvent.change(seedField('Gloves'), { target: { value: '5' } })
    fireEvent.keyDown(seedField('Gloves'), { key: 'Enter' })
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    await choose('Gloves', 'Moto Gloves', 'Spearmint')
    const moto = await nextLoad(posts, 3)
    expect(moto.combo.gloves_float).toBe('0.7')
    expect(moto.combo).not.toHaveProperty('gloves_seed')
    viewer.loaded(moto.id)
    await withKarambit('Case Hardened', posts)
    openLook('Knife')
    release('Knife', '0.5')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    const fade = await withKarambit('Fade', posts)
    expect(fade.combo.knife_float).toBe('0.08')
    // Gloves keep theirs.
    expect(fade.combo.gloves_float).toBe('0.7')
    openLook('Knife')
    const vanilla = await withKarambit('Vanilla', posts)
    expect(vanilla.combo).not.toHaveProperty('knife_float')
    expect(vanilla.combo).not.toHaveProperty('knife_seed')
    expect(lookPanel('Knife')).toBeNull()
    expect(lookToggle('Knife')).toBeNull()
  })

  it('starts a new attempt with the visitor’s values after a failed change', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    const first = frame()
    openLook('Gloves')
    release('Gloves', '0.3')
    viewer.error('assets-unavailable', true, 'From the viewer.', { id: loadsOf(posts)[0].id, kept: false })
    expect(inWindow().getByText('The 3D view could not be loaded.', VISIBLE)).toBeInTheDocument()
    // The panel stays open, and its next change starts a new attempt.
    expect(lookPanel('Gloves')).toBeInTheDocument()
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Battle-Scarred' }))
    })
    await waitFor(() => expect(frames()).toHaveLength(1))
    expect(frame()).not.toBe(first)
    expect(new URL(frame().src).searchParams.get('gloves_float')).toBe('0.625')
  })

  it('keeps nothing in the address or the browser', async () => {
    const site = await drawnPlayground()
    openLook('Gloves')
    release('Gloves', '0.3')
    act(() => {
      fireEvent.click(inPanel('Gloves').getByRole('button', { name: 'Random pattern' }))
    })
    expect(site.url()).toBe('/')
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe('')
  })

  it('gives every control 44 px on a phone and its hover look on focus, with no ring', async () => {
    await drawnPlayground()
    await withKarambit('Case Hardened', recordPosts())
    openLook('Knife')
    const controls = [lookToggle('Knife')!, ...inPanel('Knife').getAllByRole('button'), slider('Knife'), seedField('Knife')]
    for (const control of controls) {
      const classes = control.className.split(/\s+/)
      expect(classes, control.getAttribute('aria-label') ?? control.textContent ?? '').toContain('min-h-11')
      expect(classes.filter((c) => /(^|:)(outline|ring)/.test(c))).toEqual([])
      const hover = classes.filter((c) => c.startsWith('hover:')).map((c) => c.slice('hover:'.length))
      const focus = classes.filter((c) => c.startsWith('focus-visible:')).map((c) => c.slice('focus-visible:'.length))
      expect(focus).toEqual(hover)
    }
  })
})
