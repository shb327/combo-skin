import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { combo, fakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import {
  ALL_ACTIONS,
  VERTIGO,
  VIEWER_ORIGIN,
  frame,
  frames,
  recordPosts,
  stubFullscreen,
  stubMatchMedia,
  stubWebGL2,
  viewer,
} from '@/test/viewer'
import { A, B, GLOVES, OTHER_PATH, PATH, RUBY, VISIBLE, inWindow, loadWindowCode, open, site, windowElement } from '@/test/window'
import { STALL_MS } from './messages'
import { viewerCombo } from './params'

const MIRAGE = { id: 'de_mirage', name: 'Mirage' }
const DARRYL = 'Bloody Darryl The Strapped | The Professionals'
const DARRYL_INDEX = 4613
const PICK = 'Operator | FBI SWAT'
const PICK_INDEX = 5305
const DEFAULT = 'Lt. Commander Ricksaw | NSWC SEAL'

beforeAll(loadWindowCode)

afterEach(() => {
  vi.useRealTimers()
})

/** Opens combo A's window on a version 2 viewer (or `ready` fields) and draws it. Reduced motion,
 * so the screenshot goes at once. */
async function drawn(ready: Record<string, unknown> = {}, actions: string[] | undefined = ALL_ACTIONS) {
  stubWebGL2()
  stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
  const result = await site()
  await open(0)
  const posts = recordPosts()
  viewer.ready2(ready)
  viewer.loaded(null, actions ? { actions } : {})
  return { ...result, posts }
}

const action = (name: string) => inWindow().queryByRole('button', { name })
const mapButton = () => inWindow().queryByRole('button', { name: /^Map: / })
const mapList = () => inWindow().queryByRole('listbox', { name: 'Maps' })
/** Opens the map menu and returns its entries' names. */
async function mapNames() {
  await userEvent.click(mapButton()!)
  return within(mapList()!).getAllByRole('option').map((o) => o.textContent)
}
async function chooseMap(name: string) {
  await userEvent.click(mapButton()!)
  await userEvent.click(within(mapList()!).getByRole('option', { name }))
}
const loads = (posts: { messages(): Record<string, unknown>[] }) =>
  posts.messages().filter((message) => message.type === 'cs3d:load')
const agentButton = () => inWindow().getByRole('button', { name: /^Agent: / })
/** The item fields of combo A, as `cs3d:load` sends them. */
const aFieldsOnly = () =>
  Object.fromEntries(Object.entries(viewerCombo(A)).filter(([, value]) => value !== undefined))
/** With its agent. */
const aFields = () => ({ ...aFieldsOnly(), agent: '5404' })

describe('the game’s actions', () => {
  it('shows Inspect, Light swing and Heavy swing with their keys, disabled until the combo is drawn', async () => {
    stubWebGL2()
    await site()
    await open(0)
    viewer.ready2()
    for (const [name, hint] of [
      ['Inspect', 'F'],
      ['Light swing', 'Left click'],
      ['Heavy swing', 'Right click'],
    ]) {
      expect(action(name)).toBeDisabled()
      expect(within(action(name)!).getByText(hint)).toBeInTheDocument()
    }
    expect(action('Inspect')).toHaveAttribute('aria-keyshortcuts', 'F')
    viewer.loaded(null, { actions: ALL_ACTIONS })
    for (const name of ['Inspect', 'Light swing', 'Heavy swing']) expect(action(name)).toBeEnabled()
  })

  it('posts each action to the viewer’s origin only', async () => {
    const { posts } = await drawn()
    await userEvent.click(action('Inspect')!)
    await userEvent.click(action('Light swing')!)
    await userEvent.click(action('Heavy swing')!)
    const sent = posts.messages()
    expect(sent.map((m) => [m.type, m.attack])).toEqual([
      ['cs3d:inspect', undefined],
      ['cs3d:attack', 'light'],
      ['cs3d:attack', 'heavy'],
    ])
    for (const message of sent) expect(message.id).toMatch(/\S{16,}/)
    expect(new Set(posts.targets())).toEqual(new Set([VIEWER_ORIGIN]))
  })

  it('plays the inspect on F from the window’s controls, not while typing in the agent search', async () => {
    const { posts } = await drawn()
    inWindow().getByRole('button', { name: 'Close' }).focus()
    await userEvent.keyboard('f')
    expect(posts.messages().filter((m) => m.type === 'cs3d:inspect')).toHaveLength(1)
    await userEvent.click(agentButton())
    await userEvent.keyboard('f')
    expect(inWindow().getByRole('combobox', { name: 'Search agents' })).toHaveValue('f')
    expect(posts.messages().filter((m) => m.type === 'cs3d:inspect')).toHaveLength(1)
  })

  it('offers only the actions built for the knife drawn', async () => {
    await drawn({}, ['inspect'])
    expect(action('Inspect')).toBeInTheDocument()
    expect(action('Light swing')).toBeNull()
    expect(action('Heavy swing')).toBeNull()
  })

  it('hides the key hints on a touch-first device, and the buttons still play', async () => {
    stubWebGL2()
    stubMatchMedia((query) => query.includes('hover: none') || query.includes('prefers-reduced-motion'))
    await site()
    await open(0)
    const posts = recordPosts()
    viewer.ready2()
    viewer.loaded(null, { actions: ALL_ACTIONS })
    expect(inWindow().queryByText('F')).toBeNull()
    expect(inWindow().queryByText('Left click')).toBeNull()
    expect(inWindow().queryByText('Right click')).toBeNull()
    await userEvent.click(action('Light swing')!)
    expect(posts.last('cs3d:attack')).toMatchObject({ attack: 'light' })
  })
})

describe('an older viewer', () => {
  it.each([
    ['protocol version 1', () => viewer.ready()],
    ['features that are not a list', () => viewer.ready2({ features: 'attack' })],
  ])('with %s, offers Inspect, Full screen and Close only', async (_, ready) => {
    stubWebGL2()
    stubFullscreen()
    stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
    await site()
    await open(0)
    const posts = recordPosts()
    ready()
    viewer.loaded()
    const names = inWindow()
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'))
    expect(names).toEqual(['Full screen', 'Close', 'Inspect'])
    expect(mapButton()).toBeNull()
    expect(inWindow().queryByRole('button', { name: /^Agent/ })).toBeNull()
    await userEvent.click(action('Inspect')!)
    expect(posts.last('cs3d:inspect')).toBeDefined()
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    expect(frames()).toHaveLength(0)
    expect(document.querySelectorAll('dialog')).toHaveLength(0)
  })
})

describe('the map', () => {
  it('lists Vertigo, marked current', async () => {
    await drawn()
    expect(mapButton()).toHaveAccessibleName('Map: Vertigo')
    expect(await mapNames()).toEqual(['Vertigo'])
    expect(within(mapList()!).getByRole('option', { name: 'Vertigo' })).toHaveAttribute('aria-selected', 'true')
  })

  it('reloads the same combo on another map, ignoring the earlier load’s events', async () => {
    const { posts } = await drawn({ maps: [VERTIGO, MIRAGE] })
    await chooseMap('Mirage')
    const load = posts.last('cs3d:load')!
    expect(load).toEqual({ type: 'cs3d:load', id: expect.stringMatching(/\S{16,}/), combo: aFields(), map: 'de_mirage' })
    expect(inWindow().getByText('Loading the map…')).toBeInTheDocument()
    expect(action('Inspect')).toBeDisabled()
    viewer.progress(2, 4, load.id as string)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
    // An event of the URL's load, after the new one started, changes nothing.
    viewer.loaded(null)
    expect(inWindow().getByText('Loading the map…')).toBeInTheDocument()
    viewer.loaded(load.id as string, { map: 'de_mirage', actions: ALL_ACTIONS })
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(mapButton()).toHaveAccessibleName('Map: Mirage')
    expect(action('Inspect')).toBeEnabled()
    // Back to the default map: no map in the load.
    await chooseMap('Vertigo')
    expect(posts.last('cs3d:load')).toEqual({ type: 'cs3d:load', id: expect.any(String), combo: aFields() })
  })

  it('falls back to the default map when the viewer refuses one', async () => {
    const { posts } = await drawn({ maps: [VERTIGO, MIRAGE] })
    await chooseMap('Mirage')
    const refused = posts.last('cs3d:load')!
    viewer.error('unknown-map', false, 'No such map.', { id: refused.id as string, kept: true })
    const fallback = posts.last('cs3d:load')!
    expect(fallback.id).not.toBe(refused.id)
    expect(fallback).toEqual({ type: 'cs3d:load', id: expect.any(String), combo: aFields() })
    viewer.loaded(fallback.id as string, { map: 'de_vertigo', actions: ALL_ACTIONS })
    expect(inWindow().getByText("That map isn't available.", VISIBLE)).toBeInTheDocument()
    expect(mapButton()).toHaveAccessibleName('Map: Vertigo')
    expect(frames()).toHaveLength(1)
  })

  it('never lists the studio', async () => {
    await drawn({ maps: [{ id: 'studio', name: 'Studio' }, VERTIGO] })
    expect(await mapNames()).toEqual(['Vertigo'])
  })

  it('shows a map name with markup as plain text', async () => {
    await drawn({ maps: [VERTIGO, { id: 'de_mirage', name: '<b>x</b>' }] })
    expect(await mapNames()).toEqual(['Vertigo', '<b>x</b>'])
    expect(document.querySelector('b')).toBeNull()
  })

  it.each([
    ['an id with a space', [VERTIGO, { id: 'Bad Id', name: 'Bad' }]],
    ['a name of 41 characters', [VERTIGO, { id: 'de_long', name: 'x'.repeat(41) }]],
    ['a name with a control character', [VERTIGO, { id: 'de_ctrl', name: 'Mir\u0001age' }]],
    ['33 entries', Array.from({ length: 33 }, (_, i) => ({ id: `de_${i}`, name: `Map ${i}` }))],
    ['a string instead of a list', 'de_vertigo'],
  ])('has no map menu for %s', async (_, maps) => {
    await drawn({ maps })
    expect(mapButton()).toBeNull()
  })
})

describe('the map menu', () => {
  it('opens a list on the current map, moves with the arrows, chooses with Enter', async () => {
    const { posts } = await drawn({ maps: [VERTIGO, MIRAGE] })
    await userEvent.click(mapButton()!)
    const list = mapList()!
    expect(list).toHaveFocus()
    expect(list).toHaveAttribute('aria-activedescendant', within(list).getByRole('option', { name: 'Vertigo' }).id)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(mapList()).toBeNull()
    expect(mapButton()).toHaveFocus()
    expect(posts.last('cs3d:load')).toMatchObject({ map: 'de_mirage' })
  })

  it('loads nothing when the map drawn is chosen again', async () => {
    const { posts } = await drawn({ maps: [VERTIGO, MIRAGE] })
    const before = loads(posts).length
    await chooseMap('Vertigo')
    expect(mapList()).toBeNull()
    expect(loads(posts)).toHaveLength(before)
  })

  it('closes only the map list on Escape', async () => {
    await drawn()
    await userEvent.click(mapButton()!)
    await userEvent.keyboard('{Escape}')
    expect(mapList()).toBeNull()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
    expect(mapButton()).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(document.querySelectorAll('dialog')).toHaveLength(0)
  })
})

describe('the agent', () => {
  it('leaves the unit out of the names, except where two agents share one', async () => {
    await drawn()
    expect(agentButton()).toHaveTextContent(/^AgentLt\. Commander Ricksaw$/)
    await userEvent.click(agentButton())
    const options = within(inWindow().getByRole('listbox', { name: 'Agents' })).getAllByRole('option')
    const names = options.map((option) => option.textContent)
    expect(names[0]).toBe('Lt. Commander Ricksaw')
    expect(names.filter((name) => name!.includes(' | '))).toEqual([
      "'Two Times' McCoy | TACP Cavalry",
      "'Two Times' McCoy | USAF TACP",
      'Dragomir | Sabre',
      'Dragomir | Sabre Footsoldier',
    ])
    expect(new Set(names).size).toBe(options.length)
  })

  it('still finds an agent by its unit, and names it in full to screen readers', async () => {
    await drawn()
    await userEvent.click(agentButton())
    await userEvent.keyboard('bloody strapped professionals')
    const option = within(inWindow().getByRole('listbox')).getByRole('option')
    expect(option).toHaveTextContent(/^Bloody Darryl The Strapped$/)
    expect(option).toHaveAccessibleName(DARRYL)
  })

  it('lists the agents both the viewer and the website know, the default first, then by team', async () => {
    await drawn()
    expect(agentButton()).toHaveAccessibleName('Agent: Lt. Commander Ricksaw | NSWC SEAL')
    const before = Array.from(windowElement().querySelectorAll('img')).filter((img) => !agentButton().contains(img))
    expect(before.every((img) => img.closest('[data-screenshot]'))).toBe(true)
    expect(inWindow().queryByRole('listbox')).toBeNull()
    await userEvent.click(agentButton())
    const list = inWindow().getByRole('listbox', { name: 'Agents' })
    const options = within(list).getAllByRole('option')
    expect(options[0]).toHaveAccessibleName(DEFAULT)
    expect(options).toHaveLength(63)
    const groups = within(list).getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('aria-label'))).toEqual(['Counter-Terrorists', 'Terrorists'])
    expect(within(groups[0]).getAllByRole('option')).toHaveLength(28)
    expect(within(groups[1]).getAllByRole('option')).toHaveLength(34)
    expect(within(groups[1]).getByRole('option', { name: DARRYL })).toBeInTheDocument()
    for (const img of list.querySelectorAll('img')) {
      // Our copies, from the image bucket.
      expect(img.getAttribute('src')).toMatch(/^http:\/\/localhost:9000\/local-images\/catalog\/[0-9a-f]{32}\.png$/)
      expect(img).toHaveAttribute('referrerpolicy', 'no-referrer')
    }
  })

  it('shows the pictures at 40 px in the list, and at 28 px on the button of a larger screen', async () => {
    await drawn()
    expect(agentButton().querySelector('img')).toHaveClass('w-6', 'h-6', 'roomy:w-7', 'roomy:h-7')
    await userEvent.click(agentButton())
    const pictures = inWindow().getByRole('listbox').querySelectorAll('img')
    expect(pictures.length).toBeGreaterThan(1)
    for (const img of pictures) expect(img).toHaveClass('w-10', 'h-10')
  })

  it('keeps the picture’s space for a default the website has no picture of', async () => {
    await drawn({ defaultAgent: 99999, agents: [99999, 4613] })
    await userEvent.click(agentButton())
    const [first] = within(inWindow().getByRole('listbox')).getAllByRole('option')
    expect(first.querySelector('img')).toBeNull()
    expect(first.firstElementChild).toHaveClass('w-10', 'h-10')
  })

  it('lists only the agents in both lists', async () => {
    await drawn({ agents: [5404, 4613, 99999] })
    await userEvent.click(agentButton())
    const options = within(inWindow().getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.getAttribute('aria-label'))).toEqual([DEFAULT, DARRYL])
  })

  it('chooses an agent by keyboard and loads it; Default loads without an agent', async () => {
    const { posts } = await drawn()
    await userEvent.click(agentButton())
    await userEvent.keyboard('darr')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    const load = posts.last('cs3d:load')!
    expect(load).toEqual({ type: 'cs3d:load', id: expect.any(String), combo: { ...aFields(), agent: '4613' } })
    expect(inWindow().getByText('Loading the agent…')).toBeInTheDocument()
    viewer.loaded(load.id as string, { actions: ALL_ACTIONS })
    expect(agentButton()).toHaveAccessibleName(`Agent: ${DARRYL}`)
    expect(agentButton()).toHaveFocus()
    await userEvent.click(agentButton())
    await userEvent.click(within(inWindow().getByRole('listbox')).getByRole('option', { name: DEFAULT }))
    expect(posts.last('cs3d:load')).toEqual({ type: 'cs3d:load', id: expect.any(String), combo: aFieldsOnly() })
  })

  it('falls back to the combo’s agent when the viewer refuses a pick', async () => {
    const { posts } = await drawn()
    await userEvent.click(agentButton())
    await userEvent.click(within(inWindow().getByRole('listbox')).getByRole('option', { name: DARRYL }))
    const refused = posts.last('cs3d:load')!
    viewer.error('unknown-agent', false, 'No such agent.', { id: refused.id as string, kept: true })
    const fallback = posts.last('cs3d:load')!
    expect(fallback).toEqual({ type: 'cs3d:load', id: expect.any(String), combo: aFields() })
    viewer.loaded(fallback.id as string, { actions: ALL_ACTIONS })
    expect(inWindow().getByText("That agent isn't available.", VISIBLE)).toBeInTheDocument()
    expect(agentButton()).toHaveAccessibleName('Agent: Lt. Commander Ricksaw | NSWC SEAL')
    // The card still offers 3D: an agent is not the combo.
    await userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
    expect(screen.getAllByRole('button', { name: 'View in 3D' })).toHaveLength(2)
  })

  it('keeps the view when a change fails with the last scene kept, and Try again sends it again', async () => {
    const { posts } = await drawn()
    await userEvent.click(agentButton())
    await userEvent.click(within(inWindow().getByRole('listbox')).getByRole('option', { name: DARRYL }))
    const failed = posts.last('cs3d:load')!
    viewer.error('assets-unavailable', true, 'x', { id: failed.id as string, kept: true })
    expect(frames()).toHaveLength(1)
    expect(windowElement().querySelector('[data-screenshot]')).toBeNull()
    expect(inWindow().getByText("That agent couldn't be loaded.", VISIBLE)).toBeInTheDocument()
    expect(agentButton()).toHaveAccessibleName('Agent: Lt. Commander Ricksaw | NSWC SEAL')
    await userEvent.click(inWindow().getByRole('button', { name: 'Try again' }))
    const again = posts.last('cs3d:load')!
    expect(again.id).not.toBe(failed.id)
    expect(again).toEqual({ ...failed, id: again.id })
  })

  it('fails like a load when a change of agent stalls', async () => {
    const { posts } = await drawn()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => {
      agentButton().click()
    })
    await act(async () => {
      within(inWindow().getByRole('listbox')).getByRole('option', { name: DARRYL }).click()
    })
    expect(posts.last('cs3d:load')).toBeDefined()
    act(() => vi.advanceTimersByTime(STALL_MS - 1))
    expect(frames()).toHaveLength(1)
    act(() => vi.advanceTimersByTime(1))
    expect(frames()).toHaveLength(0)
    expect(inWindow().getByText('The 3D view could not be loaded.', VISIBLE)).toBeInTheDocument()
    expect(inWindow().getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('opens the list without the on-screen keyboard on a touch-first device, and still closes it on Escape', async () => {
    stubWebGL2()
    stubMatchMedia((query) => query.includes('hover: none') || query.includes('prefers-reduced-motion'))
    await site()
    await open(0)
    viewer.ready2()
    viewer.loaded(null, { actions: ALL_ACTIONS })
    await userEvent.click(agentButton())
    expect(inWindow().getByRole('listbox', { name: 'Agents' })).toHaveFocus()
    expect(inWindow().getByRole('combobox', { name: 'Search agents' })).not.toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(inWindow().queryByRole('listbox')).toBeNull()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
  })

  it('closes only the agent list on Escape', async () => {
    await drawn()
    await userEvent.click(agentButton())
    await userEvent.keyboard('{Escape}')
    expect(inWindow().queryByRole('listbox')).toBeNull()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
    expect(agentButton()).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(document.querySelectorAll('dialog')).toHaveLength(0)
  })
})

/** The card's combo on another agent, or on what older data says. */
const on = (one: typeof A, agent: unknown) => ({ ...one, agent_def_index: agent as number })
const sentAgent = () => new URL(frame().src).searchParams.get('agent')
const RICKSAW = 'Lt. Commander Ricksaw | NSWC SEAL'
const close = () => userEvent.click(inWindow().getByRole('button', { name: 'Close' }))
const loadId = (posts: ReturnType<typeof recordPosts>) => posts.last('cs3d:load')!.id as string
const sentLoad = (posts: ReturnType<typeof recordPosts>) =>
  posts.last('cs3d:load') as { id: string; combo: Record<string, string>; map?: string }

async function chooseAgent(name: string) {
  await userEvent.click(agentButton())
  await userEvent.click(within(inWindow().getByRole('listbox', { name: 'Agents' })).getByRole('option', { name }))
}

/** The names of the entries with the check mark. */
async function checkedAgents() {
  await userEvent.click(agentButton())
  const options = within(inWindow().getByRole('listbox', { name: 'Agents' })).getAllByRole('option')
  const checked = options.filter((option) => option.querySelector('svg')).map((option) => option.getAttribute('aria-label'))
  await userEvent.keyboard('{Escape}')
  return checked
}

/** The finish page with these combos, and the first one's window open and drawn. */
async function drawnOf(combos: (typeof A)[], ready: Record<string, unknown> = {}) {
  stubWebGL2()
  stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
  const result = await site({ combos })
  await open(0)
  const posts = recordPosts()
  viewer.ready2(ready)
  viewer.loaded(null, { actions: ALL_ACTIONS })
  return { ...result, posts }
}

describe('the combo’s agent', () => {
  it('opens the window on it, named on the button and checked in the list', async () => {
    await drawnOf([on(A, DARRYL_INDEX), B])
    expect(sentAgent()).toBe('4613')
    expect(agentButton()).toHaveAccessibleName(`Agent: ${DARRYL}`)
    expect(await checkedAgents()).toEqual([DARRYL])
  })

  it('checks the first entry when it is the viewer’s default', async () => {
    await drawnOf([A, B])
    expect(sentAgent()).toBe('5404')
    expect(agentButton()).toHaveAccessibleName(`Agent: ${RICKSAW}`)
    expect(await checkedAgents()).toEqual([DEFAULT])
  })

  it('opens a window on it from the address too', async () => {
    stubWebGL2()
    await site({ combos: [on(A, DARRYL_INDEX), B], path: `${PATH}?3d=${A.id}` })
    await userEvent.click(await screen.findByRole('button', { name: 'Load 3D view' }))
    expect(sentAgent()).toBe('4613')
  })

  it('opens every window on its own combo’s agent, whatever was picked before; the map carries over', async () => {
    const C = on(
      combo('ccccccccccc3', 7, { ...GLOVES, finish_slug: 'crimson-kimono', display_name: 'Crimson Kimono' }, RUBY),
      5305,
    )
    stubWebGL2()
    stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
    const api = fakeApi()
    api.combos(PATH, [on(A, DARRYL_INDEX), B])
    api.combos(OTHER_PATH, [C])
    const { navigate } = renderSite(PATH, { api })
    await screen.findAllByRole('article')
    await open(0)
    const posts = recordPosts()
    viewer.ready2({ maps: [VERTIGO, MIRAGE] })
    viewer.loaded(null, { actions: ALL_ACTIONS })
    await chooseAgent(PICK)
    viewer.loaded(loadId(posts), { actions: ALL_ACTIONS })
    await chooseMap('Mirage')
    // The pick stays through a change of map.
    expect(sentLoad(posts)).toMatchObject({ combo: { agent: String(PICK_INDEX) }, map: 'de_mirage' })
    viewer.loaded(loadId(posts), { actions: ALL_ACTIONS })
    expect(agentButton()).toHaveAccessibleName(`Agent: ${PICK}`)
    await close()

    await open(1)
    expect(sentAgent()).toBe('5404')
    expect(new URL(frame().src).searchParams.get('map')).toBe('de_mirage')
    await close()

    await open(0)
    expect(sentAgent()).toBe('4613')
    await close()

    act(() => navigate(OTHER_PATH))
    await screen.findByRole('article')
    await open(0)
    expect(sentAgent()).toBe('5305')
    await close()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(document.cookie).toBe('')

    // A reload: the app starts again from scratch.
    cleanup()
    await site()
    await open(0)
    expect(new URL(frame().src).searchParams.has('map')).toBe(false)
  })

  it('keeps a drawn pick through Try again after a failure', async () => {
    const { posts } = await drawnOf([on(A, DARRYL_INDEX), B])
    await chooseAgent(PICK)
    viewer.loaded(loadId(posts), { actions: ALL_ACTIONS })
    viewer.error('context-lost', true, 'x', { id: loadId(posts) })
    await userEvent.click(inWindow().getByRole('button', { name: 'Try again' }))
    expect(sentAgent()).toBe(String(PICK_INDEX))
  })

  it('opens a combo without one on the viewer’s default, also after a pick in another window', async () => {
    const { posts } = await drawnOf([A, on(B, undefined)])
    await chooseAgent(DARRYL)
    viewer.loaded(loadId(posts), { actions: ALL_ACTIONS })
    await close()
    await open(1)
    expect(sentAgent()).toBeNull()
    viewer.ready2()
    viewer.loaded(null, { actions: ALL_ACTIONS })
    expect(agentButton()).toHaveAccessibleName(`Agent: ${RICKSAW}`)
    expect(await checkedAgents()).toEqual([DEFAULT])
    expect(inWindow().queryByText("That agent isn't available.", VISIBLE)).toBeNull()
  })

  it('names nothing for one the website’s list lacks', async () => {
    await drawnOf([on(A, 99999), B])
    expect(sentAgent()).toBe('99999')
    const button = inWindow().getByRole('button', { name: 'Agent' })
    expect(button).toHaveTextContent(/^Agent$/)
    expect(button.querySelector('img')).toBeNull()
    await userEvent.click(button)
    const options = within(inWindow().getByRole('listbox', { name: 'Agents' })).getAllByRole('option')
    expect(options.filter((option) => option.querySelector('svg'))).toHaveLength(0)
    // Every entry can be picked, the default too.
    expect(options[0]).toHaveAccessibleName(DEFAULT)
  })
})

describe('an agent the viewer refuses', () => {
  it('draws the default for the combo’s own, without a notice, and does not ask for it again', async () => {
    stubWebGL2()
    stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
    await site({ combos: [on(A, DARRYL_INDEX), B] })
    await open(0)
    const posts = recordPosts()
    viewer.ready2()
    viewer.error('unknown-agent', false, 'No such agent.')
    const fallback = sentLoad(posts)
    expect(fallback.combo).toEqual(aFieldsOnly())
    viewer.loaded(fallback.id, { actions: ALL_ACTIONS })
    expect(inWindow().queryByText("That agent isn't available.")).toBeNull()
    expect(agentButton()).toHaveAccessibleName(`Agent: ${RICKSAW}`)
    expect(await checkedAgents()).toEqual([DEFAULT])

    viewer.error('context-lost', true, 'x', { id: fallback.id })
    await userEvent.click(inWindow().getByRole('button', { name: 'Try again' }))
    expect(sentAgent()).toBeNull()
    await close()
    expect(screen.getAllByRole('button', { name: 'View in 3D' })).toHaveLength(2)
  })

  it('goes back to the combo’s agent for a refused pick, with the notice', async () => {
    const { posts } = await drawnOf([on(A, DARRYL_INDEX), B])
    await chooseAgent(PICK)
    viewer.error('unknown-agent', false, 'No such agent.', { id: loadId(posts), kept: true })
    expect(sentLoad(posts).combo).toEqual({ ...aFieldsOnly(), agent: '4613' })
    viewer.loaded(loadId(posts), { actions: ALL_ACTIONS })
    expect(inWindow().getByText("That agent isn't available.", VISIBLE)).toBeInTheDocument()
    expect(agentButton()).toHaveAccessibleName(`Agent: ${DARRYL}`)
  })

  it('goes back to the default for a refused pick when the combo’s agent was refused or is missing', async () => {
    const { posts } = await drawnOf([on(A, undefined), on(B, DARRYL_INDEX)])
    await chooseAgent(PICK)
    viewer.error('unknown-agent', false, 'No such agent.', { id: loadId(posts), kept: true })
    expect(sentLoad(posts).combo).toEqual(aFieldsOnly())
    viewer.loaded(loadId(posts), { actions: ALL_ACTIONS })
    expect(inWindow().getByText("That agent isn't available.", VISIBLE)).toBeInTheDocument()
    await close()

    await open(1)
    const later = recordPosts()
    viewer.ready2()
    viewer.error('unknown-agent', false, 'No such agent.')
    viewer.loaded(loadId(later), { actions: ALL_ACTIONS })
    await chooseAgent(PICK)
    viewer.error('unknown-agent', false, 'No such agent.', { id: loadId(later), kept: true })
    expect(sentLoad(later).combo).not.toHaveProperty('agent')
    viewer.loaded(loadId(later), { actions: ALL_ACTIONS })
    expect(inWindow().getByText("That agent isn't available.", VISIBLE)).toBeInTheDocument()
  })
})

describe('the change loader', () => {
  const changeLoader = () => windowElement().querySelector('[data-change-loader]') as HTMLElement | null

  /** Combo A drawn with motion, so the change loader fades. */
  async function drawnWithMotion() {
    stubWebGL2()
    await site()
    await open(0)
    const posts = recordPosts()
    viewer.ready2({ maps: [VERTIGO, MIRAGE] })
    viewer.loaded(null, { actions: ALL_ACTIONS })
    // The first load's loader fades out first.
    await waitFor(() => expect(windowElement().querySelector('[data-screenshot]')).toBeNull())
    return posts
  }

  it('shows the centre over the darkened last frame, 250 ms after a map change, and fades out once drawn', async () => {
    const posts = await drawnWithMotion()
    await chooseMap('Mirage')
    const load = posts.last('cs3d:load')!
    const loader = changeLoader()!
    expect(windowElement().querySelector('[data-screenshot]')).toBeNull()
    expect(loader).toHaveClass('bg-black/55', '[animation:change-loader-in_150ms_ease-out_250ms_both]')
    expect(loader.className).not.toMatch(/blur|filter/)
    expect(loader.querySelector('[data-backdrop]')).toBeNull()
    const centre = within(loader)
    expect(Array.from(loader.querySelectorAll('[data-finish] img')).map((img) => img.getAttribute('src'))).toEqual([
      A.glove.image_url,
      A.knife.image_url,
    ])
    expect(centre.getByText('Specialist Gloves | Mogul with Karambit | Doppler (Ruby)')).toBeInTheDocument()
    expect(centre.getByRole('progressbar', { name: '3D view download' })).toBeInTheDocument()
    expect(centre.getByText('Loading the map…')).toBeInTheDocument()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    viewer.loaded(load.id as string, { map: 'de_mirage', actions: ALL_ACTIONS })
    expect(changeLoader()).toBe(loader)
    expect(loader).toHaveClass('opacity-0', 'transition-opacity', 'duration-200')
    expect(loader).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByRole('progressbar')).toBeNull()
    act(() => vi.advanceTimersByTime(199))
    expect(changeLoader()).not.toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(changeLoader()).toBeNull()
  })

  it('appears at 250 ms without a fade, and goes at once, with reduced motion', async () => {
    const { posts } = await drawn({ maps: [VERTIGO, MIRAGE] })
    await chooseMap('Mirage')
    const loader = changeLoader()!
    expect(loader).toHaveClass('[animation:change-loader-in_0s_250ms_both]')
    expect(loader.className).not.toMatch(/150ms/)
    viewer.loaded(posts.last('cs3d:load')!.id as string, { map: 'de_mirage', actions: ALL_ACTIONS })
    expect(changeLoader()).toBeNull()
  })
})
