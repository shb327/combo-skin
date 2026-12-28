/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { combo, fakeApi, item, screenshotOf } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { LIVE_FEATURES, VIEWER_ORIGIN, frame, frames, recordPosts, stubDataSaver, stubMatchMedia, stubScreen, stubWebGL2, viewer } from '@/test/viewer'
import { fieldsUrl } from '@/viewer/params'
import { copyUrl, pictureUrl } from '@/api/images'
import { START, lookUp } from '@/viewer/pair'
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

  it('lets a swipe on the view scroll the page, on touch-first devices only', async () => {
    await drawnPlayground()
    // Touch does nothing in the viewer, whose canvas would take the swipe: the cover takes it instead.
    const cover = windowElement().querySelector('[data-touch-cover]')!
    expect(cover).toHaveClass('absolute', 'inset-0', 'hidden', 'touch:block')
    expect(frame().nextElementSibling).toBe(cover)
    const css = readFileSync(resolve('src/index.css'), 'utf8')
    expect(css).toContain('@custom-variant touch (@media (hover: none) and (pointer: coarse));')
  })

  it('gives a picker the whole playground on phones, and the view alone above', async () => {
    await drawnPlayground()
    await userEvent.click(chooser('Knife'))
    const view = picker('Choose a knife').parentElement!
    expect(view).toHaveClass('viewer-window-view', 'relative', 'max-md:static')
    expect(view.parentElement).toBe(windowElement())
    expect(windowElement()).toHaveClass('relative')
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

  it('warns when saving data that each new knife or gloves downloads more', async () => {
    stubWebGL2()
    stubDataSaver(true)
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

  it('takes no agent from a combo’s window, and gives it none', async () => {
    stubWebGL2()
    const path = '/knives/karambit/vanilla/combos'
    const api = fakeApi()
    api.counts({ gloves: { sport: { 'hedge-maze': 1 } }, knives: { karambit: { vanilla: 1 } } })
    api.combos(path, [{ ...TOP, agent_def_index: 5305 }])
    const { navigate } = renderSite(path, { api })
    const sent = () => new URL(frame().src).searchParams.get('agent')
    const pick = async (name: RegExp) => {
      await userEvent.click(screen.getByRole('button', { name: /^Agent: / }))
      await userEvent.click(screen.getAllByRole('option', { name })[0])
    }
    const openCombo = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'View in 3D' }))
      await waitFor(() => expect(frames()).toHaveLength(1))
    }

    // A combo on its own agent, then on a pick.
    await openCombo()
    expect(sent()).toBe('5305')
    let posts = recordPosts()
    viewer.ready2()
    viewer.loaded()
    await pick(/Bloody Darryl/)
    viewer.loaded((await nextLoad(posts)).id)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    act(() => navigate('/'))
    await openPlayground()
    expect(sent()).toBeNull()
    posts = recordPosts()
    viewer.ready2()
    viewer.loaded()
    await pick(/Bloody Darryl/)
    viewer.loaded((await nextLoad(posts)).id)
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    // The playground forgets its pick too: it opens on the default agent again.
    await openPlayground()
    expect(sent()).toBeNull()
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))

    act(() => navigate(path))
    await openCombo()
    expect(sent()).toBe('5305')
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

  it('darkens the picture with a smooth fade, further down on wide screens', () => {
    stubWebGL2()
    home()
    const fade = tryIt().parentElement!
    // An eased fade (index.css), with no middle stop to show as a line.
    expect(fade).toHaveClass('md:teaser-fade')
    expect(fade.className).not.toMatch(/(^|\s)(md:|2xl:)?(via|from|to)-/)
    // Down to about half of a 16:9 picture from 1536 px wide; as before below that.
    expect(fade).toHaveClass('md:pb-28', '2xl:pb-60')
  })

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

  it('loads at once on a phone', async () => {
    stubWebGL2()
    stubScreen(390, 844, { touch: true })
    home()
    await click(tryIt())
    await waitFor(() => expect(frames()).toHaveLength(1))
    expect(inSlot().getByRole('progressbar')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load 3D view' })).toBeNull()
  })

  it('warns when saving data in the button’s place, and loads nothing before Load 3D view', async () => {
    stubWebGL2()
    stubDataSaver(true)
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
    stubDataSaver(true)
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

describe('keeping the playground in sight', () => {
  /** The box where the stylesheet puts it on a 1208 px tall screen, from `top`: jsdom has no layout. */
  function place(top: number, { margin = '110px', height = 1082 } = {}) {
    const style = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const found = style(element, pseudo)
      if (element.classList.contains('playground-box')) Object.defineProperty(found, 'scrollMarginTop', { value: margin })
      return found
    })
    vi.stubGlobal('innerHeight', 1208)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(176, top, 1907, height))
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    return scrollIntoView
  }

  it('moves the page once, at the first frame, and for no later change', async () => {
    const scrollIntoView = place(600)
    stubWebGL2()
    home()
    await openPlayground()
    viewer.ready2()
    expect(scrollIntoView).not.toHaveBeenCalled()
    viewer.loaded()
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', behavior: 'smooth' })
    expect(scrollIntoView.mock.contexts[0]).toBe(document.querySelector('.playground-box'))
    const posts = recordPosts()
    await choose('Gloves', 'Hydra Gloves', 'Emerald')
    await nextLoad(posts)
    viewer.loaded()
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })

  it('jumps with reduced motion', async () => {
    const scrollIntoView = place(600)
    stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
    await drawnPlayground()
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', behavior: 'instant' })
  })

  it.each([
    ['above', -1000],
    ['below', 1208],
  ])('leaves a visitor who scrolled on while it loaded, with the playground %s the screen', async (_, top) => {
    const scrollIntoView = place(top)
    await drawnPlayground()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('stays in sight when the window is resized, if all of it was', async () => {
    const scrollIntoView = place(110)
    await drawnPlayground()
    scrollIntoView.mockClear()
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(176, -148, 1568, 824))
    fireEvent(window, new Event('resize'))
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', behavior: 'instant' })
  })

  it('leaves the page alone on a resize after the visitor scrolled on, and once closed', async () => {
    const scrollIntoView = place(110)
    await drawnPlayground()
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(176, -600, 1907, 1082))
    fireEvent.scroll(window)
    scrollIntoView.mockClear()
    fireEvent(window, new Event('resize'))
    vi.mocked(Element.prototype.getBoundingClientRect).mockReturnValue(new DOMRect(176, 110, 1907, 1082))
    fireEvent.scroll(window)
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    fireEvent(window, new Event('resize'))
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it('never moves the page on a phone, where the stylesheet gives no scroll margin', async () => {
    const scrollIntoView = place(600, { margin: '0px' })
    await drawnPlayground()
    fireEvent(window, new Event('resize'))
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})

describe('the link to the playground', () => {
  /** The page's scrolls in order, the ones of its content's size changes included. */
  function page() {
    const moves: string[] = []
    let resize = () => {}
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe() {}
      disconnect() {
        resize = () => {}
      }
    })
    vi.stubGlobal('scrollTo', () => moves.push('top'))
    vi.stubGlobal('scrollY', 900)
    Element.prototype.scrollIntoView = function (options) {
      moves.push(this.id)
      expect(options).toEqual({ block: 'start', behavior: 'instant' })
    }
    return { moves, grows: () => resize() }
  }

  it('opens the page at the section, after its top, with the teaser and no 3D view', () => {
    const { moves } = page()
    stubWebGL2()
    home('/#playground')
    expect(moves).toEqual(['top', 'playground'])
    expect(document.getElementById('playground')).toBe(playground())
    expect(within(playground()).getByRole('button', { name: 'Try it in 3D' })).toBeInTheDocument()
    expect(frames()).toHaveLength(0)
  })

  it.each(['/', '/#other'])('leaves %s at the top', (path) => {
    const { moves } = page()
    home(path)
    expect(moves).toEqual(['top'])
  })

  it('works when only #playground is added to the open page', () => {
    const { moves } = page()
    const { navigate } = home('/')
    act(() => void navigate('/#playground'))
    expect(moves).toEqual(['top', 'playground'])
  })

  it('stays in place while the page above it loads', () => {
    const { moves, grows } = page()
    home('/#playground')
    fireEvent.scroll(window)
    grows()
    expect(moves).toEqual(['top', 'playground', 'playground'])
  })

  it.each([
    ['turns the wheel', () => fireEvent.wheel(window)],
    ['touches the page', () => fireEvent.touchStart(window)],
    ['presses a key', () => fireEvent.keyDown(window)],
    [
      'drags the scroll bar',
      () => {
        vi.stubGlobal('scrollY', 400)
        fireEvent.scroll(window)
      },
    ],
  ])('doesn’t pull back a visitor who %s', (_, acts) => {
    const { moves, grows } = page()
    home('/#playground')
    acts()
    grows()
    expect(moves).toEqual(['top', 'playground'])
  })

  it('opens there on a reload too, and gives the browser its scrolling back on leaving', () => {
    page()
    vi.stubGlobal('history', { scrollRestoration: 'auto' })
    const { navigate } = home('/#playground')
    expect(history.scrollRestoration).toBe('manual')
    act(() => void navigate('/terms'))
    expect(history.scrollRestoration).toBe('auto')
  })
})

describe('the app bar', () => {
  it('takes its height from the one place the playground’s size is worked out from', () => {
    home()
    expect(document.querySelector('header')!.className.split(/\s+/)).toContain('h-(--app-bar)')
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
    expect(css.match(/100svh - var\(--app-bar\)/g)).toHaveLength(1)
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
const looks = (side: Side) => inWindow().queryByRole('group', { name: `${side} float and pattern` })
const inLooks = (side: Side) => within(looks(side)!)
const slider = (side: Side) => inLooks(side).getByRole('slider', { name: `${side} float` })
const seedField = (side: Side) => inLooks(side).getByRole('textbox', { name: `${side} pattern seed` })
const changeLoader = () => windowElement().querySelector('[data-change-loader]') as HTMLElement | null
const follows = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

/** Drags the slider to a value and lets go. */
function release(side: Side, ...values: string[]) {
  fireEvent.pointerDown(slider(side))
  for (const value of values) fireEvent.change(slider(side), { target: { value } })
  fireEvent.pointerUp(document)
}

/** Types a seed and presses Enter, or leaves the field. */
function typeSeed(side: Side, text: string, how: 'Enter' | 'blur' = 'Enter') {
  fireEvent.change(seedField(side), { target: { value: text } })
  if (how === 'Enter') fireEvent.keyDown(seedField(side), { key: 'Enter' })
  else fireEvent.blur(seedField(side))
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
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

describe('float and pattern', () => {
  it('sit beside each choice, toward the middle, in a wear box and a pattern box; none for a Vanilla knife', async () => {
    await drawnPlayground()
    expect(follows(chooser('Gloves'), looks('Gloves')!)).toBe(true)
    expect(inLooks('Gloves').getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Previous pattern',
      'Next pattern',
    ])
    expect(inLooks('Gloves').getAllByRole('slider')).toHaveLength(1)
    expect(inLooks('Gloves').getAllByRole('textbox')).toHaveLength(1)
    // Each in a box of its own, in the choices' look.
    const wearBox = slider('Gloves').closest('[data-look-box]')!
    const patternBox = seedField('Gloves').closest('[data-look-box]')!
    expect(wearBox).not.toBe(patternBox)
    for (const box of [wearBox, patternBox]) expect(box).toHaveClass('bg-white/10', 'rounded-lg', 'h-11')
    expect(wearBox).toHaveTextContent('Float')
    expect(patternBox).toHaveTextContent('Pattern')
    expect(within(patternBox as HTMLElement).getAllByRole('button')).toHaveLength(2)
    expect(looks('Knife')).toBeNull()
    await withKarambit('Case Hardened', recordPosts())
    expect(follows(looks('Knife')!, chooser('Knife'))).toBe(true)
    expect(follows(looks('Gloves')!, looks('Knife')!)).toBe(true)
    // No panel, wear names, steps, random, named patterns or reset.
    expect(inWindow().queryByRole('region', { name: /wear and pattern/ })).toBeNull()
    for (const name of [/wear and pattern/, 'Factory New', 'Random pattern', 'Reset', /Blue Gem/]) {
      expect(inWindow().queryByRole('button', { name })).toBeNull()
    }
  })

  it('show a Vanilla knife’s boxes, saying it has no wear or pattern', async () => {
    await drawnPlayground()
    const none = () => windowElement().querySelector('[data-look-none]') as HTMLElement | null
    expect(follows(looks('Gloves')!, none()!)).toBe(true)
    expect(follows(none()!, chooser('Knife'))).toBe(true)
    const boxes = none()!.querySelectorAll('[data-look-box]')
    expect(boxes).toHaveLength(2)
    for (const box of boxes) expect(box).toHaveClass('rounded-lg', 'h-11')
    // A lighter gray than the page, a step under the boxes that can change.
    for (const box of boxes) expect(box).toHaveClass('bg-white/8')
    expect(within(none()!).getAllByText(/^(Float|Pattern)$/).every((label) => label.classList.contains('text-white/50'))).toBe(true)
    expect(within(none()!).getByText('No wear on Vanilla')).toHaveClass('text-white/60')
    expect(boxes[0]).toHaveTextContent('Float')
    expect(boxes[0]).toHaveTextContent('No wear on Vanilla')
    expect(boxes[1]).toHaveTextContent('Pattern')
    expect(boxes[1]).toHaveTextContent('None')
    expect(within(none()!).queryByRole('slider')).toBeNull()
    expect(within(none()!).queryByRole('textbox')).toBeNull()
    expect(within(none()!).queryByRole('button')).toBeNull()
    await withKarambit('Case Hardened', recordPosts())
    expect(none()).toBeNull()
  })

  it('leaves the choices’ finish pictures out on a phone, so their names have room', async () => {
    await drawnPlayground()
    for (const side of ['Gloves', 'Knife'] as const) {
      const picture = chooser(side).querySelector('img')!
      expect(picture).toHaveClass('hidden', 'roomy:block')
    }
  })

  it('give the slider exactly the finish’s range', async () => {
    await drawnPlayground()
    expect(slider('Gloves')).toHaveAttribute('min', '0.06')
    expect(slider('Gloves')).toHaveAttribute('max', '0.8')
    expect(slider('Gloves')).toHaveAttribute('step', '0.001')
    await withKarambit('Fade', recordPosts())
    expect(slider('Knife')).toHaveAttribute('min', '0')
    expect(slider('Knife')).toHaveAttribute('max', '0.08')
  })

  it('show the float, with its wear name for screen readers only', async () => {
    await drawnPlayground()
    expect(looks('Gloves')).toHaveTextContent('0.060')
    release('Gloves', '0.15')
    expect(looks('Gloves')).toHaveTextContent('0.150')
    expect(looks('Gloves')).not.toHaveTextContent('Field-Tested')
    expect(slider('Gloves')).toHaveAttribute('aria-valuetext', '0.150, Field-Tested')
  })

  it('draw the slider’s float on release only, in the same iframe with the visitor’s agent', async () => {
    await drawnPlayground()
    const iframe = frame()
    const posts = recordPosts()
    await userEvent.click(inWindow().getByRole('button', { name: /^Agent/ }))
    await userEvent.click(inWindow().getAllByRole('option', { name: /Bloody Darryl/ })[0])
    viewer.loaded((await nextLoad(posts)).id)
    fireEvent.pointerDown(slider('Gloves'))
    fireEvent.change(slider('Gloves'), { target: { value: '0.3' } })
    fireEvent.change(slider('Gloves'), { target: { value: '0.42' } })
    expect(loadsOf(posts)).toHaveLength(1)
    // The number follows the drag.
    expect(looks('Gloves')).toHaveTextContent('0.420')
    act(() => {
      fireEvent.pointerUp(document)
    })
    expect(loadsOf(posts)).toHaveLength(2)
    expect(frame()).toBe(iframe)
    // Only the float changes: the knife, the gloves' finish and the agent stay.
    const fields = Object.entries({ ...START_FIELDS(), gloves_float: '0.42' }).filter(([, value]) => value !== undefined)
    expect(loadsOf(posts)[1].combo).toEqual({ ...Object.fromEntries(fields), agent: '4613' })
  })

  it('draw keyboard steps on the slider 400 ms after the last key', async () => {
    await drawnPlayground()
    const posts = recordPosts()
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

  it('take a typed seed from 0 to 1000, and never send a seed of 0', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    const type = (text: string, how: 'Enter' | 'blur') => {
      typeSeed('Gloves', text, how)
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

  it('step the seed with − and +, drawn 300 ms after the last press', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    fakeTimers()
    const plus = inLooks('Gloves').getByRole('button', { name: 'Next pattern' })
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
    const minus = inLooks('Gloves').getByRole('button', { name: 'Previous pattern' })
    for (let i = 0; i < 5; i++) fireEvent.click(minus)
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(seedField('Gloves')).toHaveValue('0')
    expect(loadsOf(posts).at(-1)!.combo).not.toHaveProperty('gloves_seed')
  })

  it('say what loads, from 600 ms; swaps keep 250 ms', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    release('Gloves', '0.3')
    expect(within(changeLoader()!).getByText('Loading the wear…')).toBeInTheDocument()
    expect(changeLoader()).toHaveClass('[animation:change-loader-in_150ms_ease-out_600ms_both]')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    typeSeed('Gloves', '42')
    expect(within(changeLoader()!).getByText('Loading the pattern…')).toBeInTheDocument()
    expect(changeLoader()).toHaveClass('[animation:change-loader-in_150ms_ease-out_600ms_both]')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    await choose('Knife', 'Karambit', 'Fade')
    await nextLoad(posts, 3)
    expect(within(changeLoader()!).getByText('Loading the knife…')).toBeInTheDocument()
    expect(changeLoader()).toHaveClass('[animation:change-loader-in_150ms_ease-out_250ms_both]')
  })

  it('stay usable while their own change loads, and wait during a swap', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    release('Gloves', '0.3')
    expect(slider('Gloves')).toBeEnabled()
    expect(chooser('Gloves')).toBeDisabled()
    release('Gloves', '0.6')
    expect(loadsOf(posts)).toHaveLength(2)
    // The first load's events change nothing: the newer one supersedes it.
    viewer.loaded(loadsOf(posts)[0].id)
    expect(within(changeLoader()!).getByText('Loading the wear…')).toBeInTheDocument()
    viewer.loaded(loadsOf(posts)[1].id)
    expect(chooser('Gloves')).toBeEnabled()
    await choose('Knife', 'Karambit', 'Fade')
    await nextLoad(posts, 3)
    expect(slider('Gloves')).toBeDisabled()
    expect(seedField('Gloves')).toBeDisabled()
  })

  it('carry the float over a swap, clamped, and reset the seed', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    release('Gloves', '0.7')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    typeSeed('Gloves', '5')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    await choose('Gloves', 'Moto Gloves', 'Spearmint')
    const moto = await nextLoad(posts, 3)
    expect(moto.combo.gloves_float).toBe('0.7')
    expect(moto.combo).not.toHaveProperty('gloves_seed')
    expect(seedField('Gloves')).toHaveValue('0')
    viewer.loaded(moto.id)
    await withKarambit('Case Hardened', posts)
    release('Knife', '0.5')
    viewer.loaded(loadsOf(posts).at(-1)!.id)
    const fade = await withKarambit('Fade', posts)
    expect(fade.combo.knife_float).toBe('0.08')
    // Gloves keep theirs.
    expect(fade.combo.gloves_float).toBe('0.7')
    const vanilla = await withKarambit('Vanilla', posts)
    expect(vanilla.combo).not.toHaveProperty('knife_float')
    expect(vanilla.combo).not.toHaveProperty('knife_seed')
    expect(looks('Knife')).toBeNull()
  })

  it('start a new attempt with the visitor’s values after a failed change', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    const first = frame()
    release('Gloves', '0.3')
    viewer.error('assets-unavailable', true, 'From the viewer.', { id: loadsOf(posts)[0].id, kept: false })
    expect(inWindow().getByText('The 3D view could not be loaded.', VISIBLE)).toBeInTheDocument()
    expect(slider('Gloves')).toBeEnabled()
    release('Gloves', '0.625')
    await waitFor(() => expect(frames()).toHaveLength(1))
    expect(frame()).not.toBe(first)
    expect(new URL(frame().src).searchParams.get('gloves_float')).toBe('0.625')
  })

  it('keep nothing in the address or the browser', async () => {
    const site = await drawnPlayground()
    release('Gloves', '0.3')
    typeSeed('Gloves', '77')
    expect(site.url()).toBe('/')
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe('')
  })

  it('step the seed while − or + is held, and load once after letting go', async () => {
    await drawnPlayground()
    const posts = recordPosts()
    fakeTimers()
    const plus = inLooks('Gloves').getByRole('button', { name: 'Next pattern' })
    fireEvent.pointerDown(plus, { button: 0 })
    expect(seedField('Gloves')).toHaveValue('1')
    advance(399)
    expect(seedField('Gloves')).toHaveValue('1')
    advance(1)
    expect(seedField('Gloves')).toHaveValue('2')
    advance(240)
    expect(seedField('Gloves')).toHaveValue('5')
    expect(loadsOf(posts)).toHaveLength(0)
    fireEvent.pointerUp(document)
    // The click that ends the press adds nothing.
    fireEvent.click(plus, { detail: 1 })
    advance(1000)
    expect(seedField('Gloves')).toHaveValue('5')
    expect(loadsOf(posts)).toHaveLength(1)
    expect(loadsOf(posts)[0].combo.gloves_seed).toBe('5')
  })

  it('are 44 px tall, with their hover look on focus and no ring', async () => {
    await drawnPlayground()
    await withKarambit('Case Hardened', recordPosts())
    const buttons = [...inLooks('Gloves').getAllByRole('button'), ...inLooks('Knife').getAllByRole('button')]
    for (const control of [slider('Gloves'), slider('Knife'), ...buttons]) {
      expect(control.className.split(/\s+/)).toContain('min-h-11')
    }
    for (const control of [slider('Gloves'), seedField('Gloves'), slider('Knife'), seedField('Knife'), ...buttons]) {
      const classes = control.className.split(/\s+/)
      expect(classes.filter((c) => /(^|:)(outline|ring)/.test(c))).toEqual([])
      const hover = classes.filter((c) => c.startsWith('hover:')).map((c) => c.slice('hover:'.length))
      const focus = classes.filter((c) => c.startsWith('focus-visible:')).map((c) => c.slice('focus-visible:'.length))
      expect(focus).toEqual(hover)
    }
  })
})

describe('live float and pattern', () => {
  type Look = { id: string; look: Record<string, string> }
  const setLooks = (posts: ReturnType<typeof recordPosts>) =>
    posts.messages().filter((m) => m.type === 'cs3d:setLook') as unknown as Look[]
  const lastLook = (posts: ReturnType<typeof recordPosts>) => setLooks(posts).at(-1)!

  /** The playground drawn by a viewer that lists `look`. */
  async function livePlayground() {
    stubWebGL2()
    const site = home()
    await openPlayground()
    viewer.ready2({ features: LIVE_FEATURES })
    viewer.loaded()
    return site
  }

  it('draws a drag as it moves, one change at a time, the latest next, and never loads', async () => {
    await livePlayground()
    const iframe = frame()
    const posts = recordPosts()
    fireEvent.pointerDown(slider('Gloves'))
    fireEvent.change(slider('Gloves'), { target: { value: '0.1' } })
    expect(setLooks(posts)).toHaveLength(1)
    expect(lastLook(posts).look).toEqual({ gloves_float: '0.1' })
    // The first is in flight: the next moves wait, and only the latest is kept.
    for (const value of ['0.2', '0.3', '0.4', '0.5']) fireEvent.change(slider('Gloves'), { target: { value } })
    expect(setLooks(posts)).toHaveLength(1)
    expect(looks('Gloves')).toHaveTextContent('0.500')
    viewer.lookDrawn(setLooks(posts)[0].id)
    expect(setLooks(posts)).toHaveLength(2)
    expect(lastLook(posts).look).toEqual({ gloves_float: '0.5' })
    act(() => {
      fireEvent.pointerUp(document)
    })
    viewer.lookDrawn(lastLook(posts).id)
    expect(setLooks(posts)).toHaveLength(2)
    // Let go before the answer: the final value still goes.
    fireEvent.pointerDown(slider('Gloves'))
    fireEvent.change(slider('Gloves'), { target: { value: '0.6' } })
    fireEvent.change(slider('Gloves'), { target: { value: '0.65' } })
    act(() => {
      fireEvent.pointerUp(document)
    })
    expect(lastLook(posts).look).toEqual({ gloves_float: '0.6' })
    viewer.lookDrawn(lastLook(posts).id)
    expect(lastLook(posts).look).toEqual({ gloves_float: '0.65' })
    viewer.lookDrawn(lastLook(posts).id)
    expect(setLooks(posts)).toHaveLength(4)
    expect(loadsOf(posts)).toHaveLength(0)
    expect(changeLoader()).toBeNull()
    expect(inWindow().queryByText(/Loading the/)).toBeNull()
    expect(frame()).toBe(iframe)
    expect(posts.targets().every((target) => target === VIEWER_ORIGIN)).toBe(true)
  })

  it('draws each key and each − or + at once, and a typed seed on Enter or blur only', async () => {
    await livePlayground()
    const posts = recordPosts()
    for (const value of ['0.061', '0.062', '0.063']) {
      fireEvent.change(slider('Gloves'), { target: { value } })
      viewer.lookDrawn(lastLook(posts).id)
    }
    expect(setLooks(posts).map((m) => m.look.gloves_float)).toEqual(['0.061', '0.062', '0.063'])
    const plus = inLooks('Gloves').getByRole('button', { name: 'Next pattern' })
    for (let i = 0; i < 3; i++) fireEvent.click(plus)
    expect(lastLook(posts).look).toEqual({ gloves_seed: '1' })
    viewer.lookDrawn(lastLook(posts).id)
    expect(lastLook(posts).look).toEqual({ gloves_seed: '3' })
    viewer.lookDrawn(lastLook(posts).id)
    // Back to 0: sent as 0, as the viewer would otherwise keep 3.
    fireEvent.click(inLooks('Gloves').getByRole('button', { name: 'Previous pattern' }))
    viewer.lookDrawn(lastLook(posts).id)
    for (let i = 0; i < 2; i++) {
      fireEvent.click(inLooks('Gloves').getByRole('button', { name: 'Previous pattern' }))
      viewer.lookDrawn(lastLook(posts).id)
    }
    expect(lastLook(posts).look).toEqual({ gloves_seed: '0' })
    const count = setLooks(posts).length
    fireEvent.change(seedField('Gloves'), { target: { value: '387' } })
    expect(setLooks(posts)).toHaveLength(count)
    fireEvent.keyDown(seedField('Gloves'), { key: 'Enter' })
    expect(lastLook(posts).look).toEqual({ gloves_seed: '387' })
    viewer.lookDrawn(lastLook(posts).id)
    typeSeed('Gloves', '42', 'blur')
    expect(lastLook(posts).look).toEqual({ gloves_seed: '42' })
    viewer.lookDrawn(lastLook(posts).id)
    // The same value again sends nothing.
    typeSeed('Gloves', '42')
    expect(setLooks(posts)).toHaveLength(count + 2)
    expect(loadsOf(posts)).toHaveLength(0)
  })

  it('counts every press of + even when they come before the page draws again', async () => {
    await livePlayground()
    const posts = recordPosts()
    const plus = inLooks('Gloves').getByRole('button', { name: 'Next pattern' })
    act(() => {
      for (let i = 0; i < 3; i++) plus.click()
    })
    viewer.lookDrawn(lastLook(posts).id)
    expect(lastLook(posts).look).toEqual({ gloves_seed: '3' })
    expect(seedField('Gloves')).toHaveValue('3')
  })

  it('keeps stepping live while − or + is held, and stops at the ends and on letting go', async () => {
    await livePlayground()
    const posts = recordPosts()
    fakeTimers()
    const plus = inLooks('Gloves').getByRole('button', { name: 'Next pattern' })
    const minus = inLooks('Gloves').getByRole('button', { name: 'Previous pattern' })
    const answer = () => viewer.lookDrawn(lastLook(posts).id)
    fireEvent.pointerDown(plus, { button: 0 })
    expect(lastLook(posts).look).toEqual({ gloves_seed: '1' })
    answer()
    advance(400 + 80 * 2)
    expect(seedField('Gloves')).toHaveValue('4')
    answer()
    expect(lastLook(posts).look).toEqual({ gloves_seed: '4' })
    answer()
    fireEvent.pointerCancel(document)
    advance(1000)
    expect(seedField('Gloves')).toHaveValue('4')
    // A short press, and a click from the keyboard: one step each.
    fireEvent.pointerDown(plus, { button: 0 })
    fireEvent.pointerUp(document)
    fireEvent.click(plus, { detail: 1 })
    fireEvent.click(plus)
    advance(1000)
    expect(seedField('Gloves')).toHaveValue('6')
    answer()
    answer()
    // Held at the top, it stops at 1000.
    typeSeed('Gloves', '998')
    answer()
    fireEvent.pointerDown(plus, { button: 0 })
    // The viewer answers as the steps come.
    for (let i = 0; i < 20; i++) {
      advance(80)
      answer()
    }
    expect(seedField('Gloves')).toHaveValue('1000')
    fireEvent.pointerUp(document)
    expect(lastLook(posts).look).toEqual({ gloves_seed: '1000' })
    // And at 0 going down; only the main button holds.
    typeSeed('Gloves', '2')
    answer()
    fireEvent.pointerDown(minus, { button: 2 })
    advance(1000)
    expect(seedField('Gloves')).toHaveValue('2')
    fireEvent.pointerDown(minus, { button: 0 })
    for (let i = 0; i < 20; i++) {
      advance(80)
      answer()
    }
    expect(seedField('Gloves')).toHaveValue('0')
    fireEvent.pointerUp(document)
    expect(lastLook(posts).look).toEqual({ gloves_seed: '0' })
    expect(loadsOf(posts)).toHaveLength(0)
  })

  it('opens no menu and selects nothing on a long press of − or +', async () => {
    await livePlayground()
    for (const name of ['Previous pattern', 'Next pattern']) {
      const button = inLooks('Gloves').getByRole('button', { name })
      expect(fireEvent.contextMenu(button)).toBe(false)
      expect(button).toHaveClass('select-none', 'touch-manipulation')
    }
  })

  it('disables nothing while a change is in flight, and later loads carry the looks', async () => {
    await livePlayground()
    const posts = recordPosts()
    release('Gloves', '0.7')
    typeSeed('Gloves', '5')
    expect(chooser('Gloves')).toBeEnabled()
    expect(chooser('Knife')).toBeEnabled()
    expect(slider('Gloves')).toBeEnabled()
    expect(seedField('Gloves')).toBeEnabled()
    expect(inWindow().getByRole('button', { name: /^Agent/ })).toBeEnabled()
    expect(changeLoader()).toBeNull()
    viewer.lookDrawn(lastLook(posts).id)
    viewer.lookDrawn(lastLook(posts).id)
    expect(lastLook(posts).look).toEqual({ gloves_seed: '5' })
    await userEvent.click(inWindow().getByRole('button', { name: /^Agent/ }))
    await userEvent.click(inWindow().getAllByRole('option', { name: /Bloody Darryl/ })[0])
    const agent = await nextLoad(posts)
    expect(agent.combo).toMatchObject({ gloves_float: '0.7', gloves_seed: '5', agent: '4613' })
    viewer.loaded(agent.id)
    const knife = await withKarambit('Case Hardened', posts)
    expect(knife.combo).toMatchObject({ gloves_float: '0.7', gloves_seed: '5', agent: '4613' })
    // The knife's own look goes live too, with only its fields.
    release('Knife', '0.25')
    expect(lastLook(posts).look).toEqual({ knife_float: '0.25' })
  })

  it('loads the current looks once when a change is refused or not answered in 2 s', async () => {
    await livePlayground()
    const posts = recordPosts()
    release('Gloves', '0.3')
    viewer.error('bad-params', false, 'From the viewer.', { id: lastLook(posts).id, kept: true })
    expect(loadsOf(posts)).toHaveLength(1)
    expect(loadsOf(posts)[0].combo.gloves_float).toBe('0.3')
    viewer.loaded(loadsOf(posts)[0].id)
    fakeTimers()
    typeSeed('Gloves', '9')
    act(() => {
      vi.advanceTimersByTime(1999)
    })
    expect(loadsOf(posts)).toHaveLength(1)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(loadsOf(posts)).toHaveLength(2)
    expect(loadsOf(posts)[1].combo).toMatchObject({ gloves_float: '0.3', gloves_seed: '9' })
  })

  it('waits for the rebuild after a lost context instead of loading again', async () => {
    await livePlayground()
    const posts = recordPosts()
    fakeTimers()
    fireEvent.pointerDown(slider('Gloves'))
    fireEvent.change(slider('Gloves'), { target: { value: '0.2' } })
    fireEvent.change(slider('Gloves'), { target: { value: '0.25' } })
    viewer.recovering()
    // What was waiting goes now; the rebuild draws it.
    expect(lastLook(posts).look).toEqual({ gloves_float: '0.25' })
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(loadsOf(posts)).toHaveLength(0)
    viewer.loaded()
    act(() => {
      fireEvent.pointerUp(document)
    })
    expect(loadsOf(posts)).toHaveLength(0)
    expect(slider('Gloves')).toBeEnabled()
  })

  it('keeps nothing in the address or the browser', async () => {
    const site = await livePlayground()
    release('Gloves', '0.3')
    typeSeed('Gloves', '77')
    expect(site.url()).toBe('/')
    expect(window.localStorage).toHaveLength(0)
    expect(window.sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe('')
  })
})
