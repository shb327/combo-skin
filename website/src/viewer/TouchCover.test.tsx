import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { ALL_ACTIONS, frames, recordPosts, stubScreen, stubWebGL2, viewer } from '@/test/viewer'
import { inWindow, loadWindowCode, open, site } from '@/test/window'

const cover = () => document.querySelector('[data-touch-cover]')!
const AT = { isPrimary: true, pointerType: 'touch', clientX: 200, clientY: 100 }
const down = (at = {}) => fireEvent.pointerDown(cover(), { ...AT, ...at })
const move = (clientX: number) => fireEvent.pointerMove(cover(), { ...AT, clientX })
const up = () => fireEvent.pointerUp(cover(), AT)
const hold = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const tap = () => {
  down()
  hold(80)
  up()
}

/** What the page asked the viewer to play. */
function played(posts: ReturnType<typeof recordPosts>) {
  return posts
    .messages()
    .filter((m) => m.type === 'cs3d:attack' || m.type === 'cs3d:inspect')
    .map((m) => m.attack ?? 'inspect')
}

/** A combo's window on a phone held sideways, before the viewer has answered. */
async function opened() {
  stubWebGL2()
  stubScreen(844, 390, { touch: true })
  await site()
  await open(0)
  await userEvent.click(inWindow().getByRole('button', { name: 'Load 3D view' }))
  return recordPosts()
}

async function drawn(actions = ALL_ACTIONS) {
  const posts = await opened()
  viewer.ready2()
  viewer.loaded(null, { actions })
  return posts
}

beforeAll(loadWindowCode)
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('touch on the 3D view', () => {
  it('swings on a tap', async () => {
    const posts = await drawn()
    tap()
    hold(1000)
    expect(played(posts)).toEqual(['light'])
    tap()
    expect(played(posts)).toEqual(['light', 'light'])
  })

  it('inspects on a long press, once, and lifting the finger adds nothing', async () => {
    const posts = await drawn()
    down()
    hold(300)
    expect(played(posts)).toEqual([])
    hold(200)
    expect(played(posts)).toEqual(['inspect'])
    hold(2000)
    up()
    expect(played(posts)).toEqual(['inspect'])
  })

  it('plays nothing on a swipe, a cancelled press or a second finger, but allows a small move', async () => {
    const posts = await drawn()
    down()
    move(215)
    hold(1000)
    up()
    down()
    fireEvent.pointerCancel(cover(), AT)
    hold(1000)
    up()
    down()
    down({ isPrimary: false })
    hold(1000)
    up()
    expect(played(posts)).toEqual([])
    down()
    move(206)
    up()
    expect(played(posts)).toEqual(['light'])
  })

  it('plays nothing before the combo is drawn or while a change loads', async () => {
    const posts = await opened()
    tap()
    viewer.ready2({ maps: [{ id: 'de_vertigo', name: 'Vertigo' }, { id: 'de_dust2', name: 'Dust II' }] })
    tap()
    viewer.loaded(null, { actions: ALL_ACTIONS })
    // A long press the change interrupts.
    down()
    await userEvent.click(inWindow().getByRole('button', { name: /^Map: / }))
    await userEvent.click(inWindow().getByRole('option', { name: 'Dust II' }))
    expect(posts.last('cs3d:load')).toBeDefined()
    hold(1000)
    up()
    tap()
    expect(played(posts)).toEqual([])
  })

  it('plays only what the knife has', async () => {
    const posts = await drawn(['inspect'])
    tap()
    expect(played(posts)).toEqual([])
    down()
    hold(500)
    up()
    expect(played(posts)).toEqual(['inspect'])
  })

  it('closes an open list on a tap, and swings on the next', async () => {
    const posts = await drawn()
    await userEvent.click(inWindow().getByRole('button', { name: /^Agent/ }))
    expect(inWindow().getByRole('combobox', { name: 'Search agents' })).toBeInTheDocument()
    tap()
    expect(inWindow().queryByRole('combobox', { name: 'Search agents' })).toBeNull()
    expect(played(posts)).toEqual([])
    tap()
    expect(played(posts)).toEqual(['light'])
  })

  it('is there on touch-first devices only, with no zoom, selection or menu', async () => {
    await drawn()
    expect(cover()).toHaveClass('hidden', 'touch:block', 'touch-manipulation', 'select-none')
    const menu = createEvent.contextMenu(cover())
    fireEvent(cover(), menu)
    expect(menu.defaultPrevented).toBe(true)
  })

  it('swings in the playground too, but not on a tap that closes a picker', async () => {
    stubWebGL2()
    stubScreen(1024, 768, { touch: true })
    renderSite('/', { api: fakeApi() })
    const section = within(screen.getByRole('region', { name: 'Make your own combo' }))
    await act(async () => {
      fireEvent.click(section.getByRole('button', { name: 'Try it in 3D' }))
    })
    await userEvent.click(await section.findByRole('button', { name: 'Load 3D view' }))
    await waitFor(() => expect(frames()).toHaveLength(1))
    const posts = recordPosts()
    viewer.ready2()
    viewer.loaded(null, { actions: ALL_ACTIONS })
    tap()
    expect(played(posts)).toEqual(['light'])
    await userEvent.click(section.getByRole('button', { name: /^Knife: / }))
    expect(section.getByRole('region', { name: 'Choose a knife' })).toBeInTheDocument()
    tap()
    expect(section.queryByRole('region', { name: 'Choose a knife' })).toBeNull()
    expect(played(posts)).toEqual(['light'])
  })
})
