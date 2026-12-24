/** Spec 041, criteria 1 to 6: what the pages count. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { countingSite, forgetUsage, setVisibility, stubIntersections } from '@/test/usage'
import { VERTIGO, frames, recordPosts, stubWebGL2, viewer } from '@/test/viewer'
import { A_ID, B_ID, PATH, cards, inWindow, loadWindowCode, open, site as finishPage } from '@/test/window'

let site: ReturnType<typeof countingSite>
const ITEM = ['item_view', 'glove/specialist/mogul']
const MIRAGE = { id: 'de_mirage', name: 'Mirage' }

beforeAll(async () => {
  await loadWindowCode()
  await import('@/viewer/PlaygroundWindow')
})
beforeEach(() => {
  site = countingSite()
  stubWebGL2()
})
afterEach(() => {
  vi.useRealTimers()
  forgetUsage()
})

describe('an item page', () => {
  it('counts one view, and none for its 3D window', async () => {
    await finishPage()
    await open()
    fireEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await site.events()).toEqual([ITEM])
  })

  it('opened in the background, counts once it is looked at', async () => {
    setVisibility('hidden')
    await finishPage()
    setVisibility('visible')
    setVisibility('hidden')
    setVisibility('visible')
    expect(await site.events()).toEqual([ITEM])
  })

  it('counts each page opened', async () => {
    const result = await finishPage()
    await act(async () => result.navigate('/knives/karambit/vanilla/combos'))
    expect(await site.events()).toEqual([ITEM, ['item_view', 'knife/karambit/vanilla']])
  })
})

describe('a combo card', () => {
  const views = async () => (await site.events()).filter(([event]) => event === 'combo_view')
  let view: ReturnType<typeof stubIntersections>
  beforeEach(async () => {
    view = stubIntersections()
    await finishPage()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const seen = () => {
    vi.useRealTimers()
    return views()
  }

  it('counts once after a second half in view, however often it comes back', async () => {
    const [a, b] = cards()
    view.show(a, 0.5)
    wait(999)
    view.show(b, 0.7)
    wait(1)
    view.show(a, 0)
    view.show(a, 1)
    wait(5000)
    expect(await seen()).toEqual([
      ['combo_view', A_ID],
      ['combo_view', B_ID],
    ])
  })

  it('doesn’t count a shorter look, or less than half', async () => {
    const [a, b] = cards()
    view.show(a, 0.8)
    wait(900)
    view.show(a, 0.2)
    wait(900)
    view.show(a, 0.8)
    wait(900)
    view.show(a, 0)
    view.show(b, 0.49)
    wait(5000)
    expect(await seen()).toEqual([])
  })

  it('doesn’t count while the page is hidden, and starts again after', async () => {
    view.show(cards()[0], 1)
    wait(500)
    setVisibility('hidden')
    wait(5000)
    setVisibility('visible')
    wait(999)
    expect(site.beacon).toHaveBeenCalledTimes(1)
    wait(1)
    expect(await seen()).toEqual([['combo_view', A_ID]])
  })
})

describe('a 3D window', () => {
  const others = async () => (await site.events()).filter(([event]) => event !== 'item_view')

  it('counts a view when the combo is first drawn, once per opening', async () => {
    await finishPage()
    await open()
    viewer.ready2()
    expect(await others()).toEqual([])
    viewer.loaded()
    viewer.recovering()
    viewer.loaded()
    // Fails later, and is tried again.
    viewer.error('load-failed', true)
    await userEvent.click(inWindow().getByRole('button', { name: 'Try again' }))
    viewer.ready2()
    viewer.loaded()
    expect(await others()).toEqual([['view_3d', A_ID]])
  })

  it('counts nothing for a failure or a cancelled one, and one view after a retry', async () => {
    await finishPage()
    await open()
    fireEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await open(1)
    viewer.ready2()
    viewer.error('load-failed', true)
    expect(await others()).toEqual([])
    await userEvent.click(inWindow().getByRole('button', { name: 'Try again' }))
    viewer.ready2()
    viewer.loaded()
    expect(await others()).toEqual([['view_3d', B_ID]])
  })

  const pick = async (kind: 'Map' | 'Agent', name: RegExp) => {
    await userEvent.click(inWindow().getByRole('button', { name: new RegExp(`^${kind}`) }))
    await userEvent.click(inWindow().getByRole('option', { name }))
  }
  const picks = async () => (await others()).filter(([event]) => event !== 'view_3d')

  it('counts a picked map and agent once drawn, the default ones by their own names', async () => {
    await finishPage()
    await open()
    viewer.ready2({ maps: [VERTIGO, MIRAGE] })
    viewer.loaded()
    const posts = recordPosts()
    const drawn = () => viewer.loaded(posts.last('cs3d:load')!.id as string)
    await pick('Map', /Mirage/)
    expect(await picks()).toEqual([])
    drawn()
    viewer.recovering(posts.last('cs3d:load')!.id as string)
    drawn()
    await pick('Map', /Vertigo/)
    drawn()
    await pick('Agent', /Blueberries/)
    drawn()
    await pick('Agent', /^Default/)
    drawn()
    expect(await picks()).toEqual([
      ['map_pick', 'de_mirage'],
      ['map_pick', 'de_vertigo'],
      ['agent_pick', expect.stringMatching(/^\d+$/)],
      ['agent_pick', '5404'],
    ])
  })

  it('doesn’t count a refused pick, nor what is drawn instead', async () => {
    await finishPage()
    await open()
    viewer.ready2({ maps: [VERTIGO, MIRAGE] })
    viewer.loaded()
    const posts = recordPosts()
    const last = () => posts.last('cs3d:load')!.id as string
    await pick('Map', /Mirage/)
    viewer.error('unknown-map', false, 'No.', { id: last(), kept: true })
    viewer.loaded(last())
    await pick('Agent', /Blueberries/)
    viewer.error('unknown-agent', false, 'No.', { id: last(), kept: true })
    viewer.loaded(last())
    expect(await picks()).toEqual([])
  })
})

describe('the playground', () => {
  const region = () => screen.getByRole('region', { name: 'Make your own combo' })
  const view = () => within(document.querySelector<HTMLElement>('[data-playground-view]')!)
  const openIt = async () => {
    await act(async () => {
      fireEvent.click(within(region()).getByRole('button', { name: 'Try it in 3D' }))
    })
    await waitFor(() => expect(frames()).toHaveLength(1))
    viewer.ready2()
  }
  const choose = async (side: 'Gloves' | 'Knife', type: string, finish: string) => {
    await userEvent.click(view().getByRole('button', { name: new RegExp(`^${side}: `) }))
    const panel = within(view().getByRole('region', { name: side === 'Gloves' ? 'Choose gloves' : 'Choose a knife' }))
    await userEvent.click(panel.getByRole('button', { name: type }))
    await act(async () => {
      fireEvent.click(panel.getByRole('button', { name: `${type} | ${finish}` }))
    })
  }

  it('counts each opening at its first frame, and each finish once drawn', async () => {
    renderSite('/', { api: fakeApi() })
    await openIt()
    expect(await site.events()).toEqual([])
    viewer.loaded()
    const posts = recordPosts()
    const last = () => posts.last('cs3d:load')!.id as string
    await choose('Gloves', 'Moto Gloves', 'Spearmint')
    expect(await site.events()).toEqual([['playground_open']])
    viewer.loaded(last())
    // One that couldn't be drawn, then the other side: only what is drawn counts.
    await choose('Knife', 'Butterfly Knife', 'Vanilla')
    viewer.error('load-failed', true, 'No.', { id: last(), kept: true })
    await userEvent.click(view().getByRole('button', { name: 'Close' }))
    await openIt()
    viewer.loaded()
    expect(await site.events()).toEqual([
      ['playground_open'],
      ['playground_pick', 'glove/moto/spearmint'],
      ['playground_open'],
    ])
  })
})

describe('the search', () => {
  const field = () => screen.getAllByPlaceholderText('Search knives & gloves...').at(-1)!
  const openSearch = () => userEvent.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!)
  const searches = async () => (await site.events()).filter(([event]) => event === 'search').length

  it('counts one when it is closed after typing, by any way out', async () => {
    renderSite('/', { api: fakeApi() })
    await openSearch()
    await userEvent.type(field(), 'secret words')
    expect(await searches()).toBe(0)
    await userEvent.keyboard('{Escape}{Escape}')
    expect(await searches()).toBe(1)
    // Opened again on the same text, and left as it was.
    await openSearch()
    await userEvent.keyboard('{Escape}')
    expect(await searches()).toBe(1)
    await openSearch()
    await userEvent.type(field(), 'x')
    fireEvent.mouseDown(document.body)
    expect(await searches()).toBe(2)
    await openSearch()
    await userEvent.type(field(), 'y')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await searches()).toBe(3)
    expect((await site.bodies()).join()).not.toMatch(/secret/)
  })

  it('counts one when a result is chosen, and none for an empty one', async () => {
    renderSite('/', { api: fakeApi() })
    await openSearch()
    await userEvent.type(field(), 'ab')
    await userEvent.clear(field())
    await userEvent.type(field(), '  ')
    await userEvent.keyboard('{Escape}')
    expect(await searches()).toBe(0)
    await openSearch()
    await userEvent.clear(field())
    await userEvent.type(field(), 'mogul')
    await userEvent.click(screen.getAllByRole('button', { name: /Specialist Gloves \| Mogul/ }).at(-1)!)
    expect(await searches()).toBe(1)
  })
})

it('counts nothing on a site that wasn’t built to', async () => {
  vi.stubEnv('VITE_SITE_ORIGIN', undefined)
  await finishPage()
  await open()
  viewer.ready2()
  viewer.loaded()
  expect(await site.events()).toEqual([])
  expect(PATH).toContain('mogul')
})
