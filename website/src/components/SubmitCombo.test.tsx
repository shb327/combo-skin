/** The Submit a Combo form: what it asks (spec 038, R28 to R32), and sending it (spec 039). */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  KARAMBIT_RUBY,
  MOGUL,
  combo,
  deferred,
  fakeApi,
  json,
  pagesFallback,
  refused,
  stored,
  type Reply,
} from '@/test/fakeApi'
import { renderSite } from '@/test/render'

const ID = 'aaaaaaaaaaa1'
const row = () => screen.getByRole('button', { name: 'Submit a Combo' })
const form = () => screen.getByRole('dialog', { name: 'Submit a Combo' })
const button = (name: string | RegExp) => within(form()).getByRole('button', { name })
const field = (name: RegExp) => within(form()).getByRole<HTMLTextAreaElement>('textbox', { name })
const picker = (name: string) => within(form()).queryByRole('region', { name })
const THANKS = 'Thanks, your combo is in'

type User = ReturnType<typeof userEvent.setup>

/** The home page with the form open. The site has one combo: Mogul with the Ruby karambit. */
async function openForm({ known = true } = {}) {
  const user = userEvent.setup()
  const api = fakeApi()
  if (known) api.combos('/gloves/specialist/mogul/combos', [combo(ID, 9.5, MOGUL, KARAMBIT_RUBY)])
  const site = renderSite('/', { api })
  await act(async () => {})
  await user.click(row())
  return { user, api, site }
}

async function pick(user: User, tile: string | RegExp, search: string, name: string) {
  await user.click(button(tile))
  await user.type(within(form()).getByRole('searchbox'), search)
  await user.click(button(name))
}
const pickGloves = (user: User) => pick(user, 'Choose gloves', 'mogul', 'Specialist Gloves | Mogul')
const pickRuby = (user: User, tile: string | RegExp = 'Choose a knife') =>
  pick(user, tile, 'karambit ruby', 'Karambit | Doppler (Ruby)')
const pickVanilla = (user: User) => pick(user, 'Choose a knife', 'karambit vanilla', 'Karambit | Vanilla')

function asksBeforeLeaving() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Submit a Combo', () => {
  // Criterion 35
  it('opens a window from its row', async () => {
    await openForm()
    expect(form()).toHaveAttribute('open')
    expect(button('Choose gloves')).toHaveFocus()
    expect(button('Choose a knife')).toBeInTheDocument()
    expect(field(/^Description ?\(optional\)$/)).not.toBeRequired()
    expect(field(/^Contact ?\(optional\)$/)).not.toBeRequired()
    expect(within(form()).getAllByRole('textbox')).toHaveLength(2)
  })

  // Criterion 36
  it('chooses gloves and a knife in the window', async () => {
    const { user } = await openForm({ known: false })
    await user.click(button('Choose gloves'))
    expect(picker('Choose gloves')).toBeVisible()
    expect(within(form()).getByRole('searchbox', { name: 'Search gloves' })).toHaveFocus()
    expect(within(form()).queryByRole('button', { name: 'Send combo' })).toBeNull()
    await user.click(button('Close gloves'))
    expect(button('Choose gloves')).toHaveFocus()

    await pickGloves(user)
    expect(picker('Choose gloves')).toBeNull()
    expect(button('Gloves: Specialist Gloves | Mogul')).toHaveFocus()
    expect(button('Gloves: Specialist Gloves | Mogul')).toHaveTextContent('Specialist GlovesMogul')

    await pickRuby(user)
    expect(button('Knife: Karambit | Doppler (Ruby)')).toHaveFocus()
    // It opens again on what was chosen.
    await user.click(button('Knife: Karambit | Doppler (Ruby)'))
    expect(button('Karambit | Doppler (Ruby)')).toHaveAttribute('aria-current', 'true')
  })

  it('scrolls the types from edge to edge of the window, without a scroll bar', async () => {
    const { user } = await openForm({ known: false })
    await user.click(button('Choose a knife'))
    // jsdom lays nothing out: the negative margins undo the picker's padding, and the row's own
    // padding is inside what scrolls.
    const types = within(form()).getByRole('group', { name: 'Types' })
    expect(types).toHaveClass('[scrollbar-width:none]', '[&::-webkit-scrollbar]:hidden')
    expect(picker('Choose a knife')).toHaveClass('px-2', 'md:px-6')
    expect(types.parentElement).toHaveClass('-mx-2', 'md:-mx-6')
    expect(types).toHaveClass('px-4', 'md:px-8')
  })

  it('goes back from the picker to the form, not to the page', async () => {
    const { user } = await openForm()
    await user.click(button('Choose a knife'))
    await user.keyboard('{Escape}')
    expect(picker('Choose a knife')).toBeNull()
    expect(button('Choose a knife')).toHaveFocus()

    await user.click(button('Choose a knife'))
    await user.click(form())
    expect(picker('Choose a knife')).toBeNull()
    expect(button('Choose a knife')).toHaveFocus()

    await user.click(form())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(row()).toHaveFocus()
  })

  // Criterion 37
  it('needs gloves and a knife', async () => {
    const { user } = await openForm({ known: false })
    await user.click(button('Send combo'))
    expect(form()).toHaveTextContent('Choose gloves and a knife.')
    expect(button('Choose gloves')).toHaveFocus()
    expect(button('Choose gloves')).toHaveAccessibleDescription('Choose gloves and a knife.')

    await pickGloves(user)
    expect(form()).not.toHaveTextContent('Choose gloves and a knife.')
    await user.click(button('Send combo'))
    expect(form()).toHaveTextContent('Choose a knife.')
    expect(button('Choose a knife')).toHaveFocus()
    expect(form()).not.toHaveTextContent(THANKS)
  })

  // Criterion 38
  it('says that a pair is on the site, and asks why', async () => {
    const { user, api } = await openForm()
    await user.type(field(/^Description/), 'They match')
    await pickGloves(user)
    await pickRuby(user)
    const link = await within(form()).findByRole('link', { name: 'See it' })
    expect(link).toHaveAttribute('href', `/gloves/specialist/mogul#${ID}`)
    expect(link).toHaveAttribute('target', '_blank')
    expect(form()).toHaveTextContent('This combo is already on the site.')
    const why = field(/^Why submit it anyway\?$/)
    expect(why).toHaveValue('They match')
    expect(why).toBeRequired()

    await user.clear(why)
    await user.click(button('Send combo'))
    expect(why).toBeInvalid()
    expect(why).toHaveFocus()
    expect(why).toHaveAccessibleDescription('Tell us why, as we already have this one.')
    expect(form()).not.toHaveTextContent(THANKS)

    expect(api.sent).toEqual([])

    await user.type(why, 'A better one')
    expect(why).toBeValid()
    api.reply(stored())
    await user.click(button('Send combo'))
    await waitFor(() => expect(form()).toHaveTextContent(THANKS))
    expect(api.sent[0].body.description).toBe('A better one')
  })

  it('gives no notice for another pair', async () => {
    const { user } = await openForm()
    await pickGloves(user)
    await pickVanilla(user)
    expect(form()).not.toHaveTextContent('already on the site')
    await pickRuby(user, /^Knife:/)
    await within(form()).findByText(/already on the site/)
  })

  it('takes a pair when the combos do not load', async () => {
    const { user, api } = await openForm({ known: false })
    await pickGloves(user)
    await pickRuby(user)
    await waitFor(() => expect(api.requests.some(({ url }) => url.endsWith('/data/gloves/specialist/mogul.json'))).toBe(true))
    expect(form()).not.toHaveTextContent('already on the site')
    api.reply(stored())
    await user.click(button('Send combo'))
    await waitFor(() => expect(form()).toHaveTextContent(THANKS))
  })

  // Criterion 39
  it('keeps what was chosen and typed for the visit', async () => {
    const { user } = await openForm({ known: false })
    expect(asksBeforeLeaving()).toBe(false)
    await pickGloves(user)
    expect(asksBeforeLeaving()).toBe(true)
    await user.type(field(/^Contact/), 'me on Discord')
    await user.keyboard('{Escape}')
    await user.click(row())
    expect(button('Gloves: Specialist Gloves | Mogul')).toBeInTheDocument()
    expect(field(/^Contact/)).toHaveValue('me on Discord')
  })
})

const FAILED = "Your combo wasn't sent. Check your connection and try again. Nothing you picked or typed is lost."

/** The form with Mogul and the vanilla karambit chosen, the next requests answered with `replies`. */
async function ready(...replies: Reply[]) {
  const opened = await openForm()
  await pickGloves(opened.user)
  await pickVanilla(opened.user)
  // The site's combos of these gloves, which the form asks for.
  await waitFor(() => expect(opened.api.requests.some(({ url }) => url.endsWith('/mogul.json'))).toBe(true))
  opened.api.reply(...replies)
  return opened
}

/** Everything that was picked and typed is still there. */
function expectKept() {
  expect(button('Gloves: Specialist Gloves | Mogul')).toBeInTheDocument()
  expect(button('Knife: Karambit | Vanilla')).toBeInTheDocument()
  expect(field(/^Description/)).toHaveValue('They match')
  expect(field(/^Contact/)).toHaveValue('me')
}

describe('sending a combo', () => {
  // Criterion 2
  it('sends the pair, the description and the contact, and nothing of the browser', async () => {
    const { user, api } = await ready(stored())
    await user.type(field(/^Description/), ' They match{Enter}twice ')
    await user.type(field(/^Contact/), ' me on Discord ')
    await user.click(button('Send combo'))
    expect(api.sent).toHaveLength(1)
    const [{ url, type, body }] = api.sent
    expect(url).toBe('http://localhost:3000/api/submissions/combo')
    expect(type).toBe('application/json')
    expect(body).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
      gloves: { type: 'specialist', finish: 'mogul' },
      knife: { type: 'karambit', finish: 'vanilla' },
      description: 'They match\ntwice',
      contact: 'me on Discord',
      topic: '',
    })
    expect(api.requests.at(-1)).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' })
  })

  it('sends a pair alone, once, and says that it is in only then', async () => {
    const answer = deferred()
    const { user, api } = await ready(answer.reply)
    await user.click(button('Send combo'))
    expect(button('Sending…')).toHaveAttribute('aria-disabled', 'true')
    expect(field(/^Description/)).toHaveAttribute('readonly')
    await user.click(button('Sending…'))
    fireEvent.submit(form().querySelector('form')!)
    // The picker stays shut too, so the pair can't change on its way.
    await user.click(button(/^Gloves:/))
    expect(picker('Choose gloves')).toBeNull()
    expect(api.sent).toHaveLength(1)
    expect(api.sent[0].body).toMatchObject({ description: '', contact: '' })
    expect(form()).not.toHaveTextContent(THANKS)

    await act(async () => answer.resolve(stored()))
    expect(within(form()).getByRole('status')).toHaveTextContent(THANKS)
    expect(button('Done')).toHaveFocus()
    expect(asksBeforeLeaving()).toBe(false)
    await user.click(button('Done'))
    await user.click(row())
    expect(button('Choose gloves')).toBeInTheDocument()
    expect(button('Choose a knife')).toBeInTheDocument()
  })

  // Criteria 3 and 4
  it.each([
    ['the site’s page instead of the inbox', pagesFallback()],
    ['a Worker that does not know combos', refused(404, 'not_found')],
    ['a refused method', new Response('', { status: 405 })],
    ['a failing inbox', refused(503, 'unavailable')],
    ['an error', new Response('oops', { status: 500 })],
    ['201 with other words', json({ status: 'ok' }, 201)],
    ['no connection', 'network-error' as const],
  ])('says it was not sent: %s', async (_, reply) => {
    const { user } = await ready(reply, stored())
    await user.type(field(/^Description/), 'They match')
    await user.type(field(/^Contact/), 'me')
    await user.click(button('Send combo'))
    expect(await within(form()).findByRole('alert')).toHaveTextContent(FAILED)
    expect(form()).not.toHaveTextContent(THANKS)
    expectKept()
    await user.click(button('Try again'))
    await waitFor(() => expect(form()).toHaveTextContent(THANKS))
  })

  it.each([
    [429, 'visitor_limit', "You've sent several combos in the last hour. Try again later, or email contact@combo.skin."],
    [429, 'daily_limit', "We can't take your combo here right now. Please email it to contact@combo.skin."],
    [503, 'inbox_full', "We can't take your combo here right now. Please email it to contact@combo.skin."],
  ])('says why for %i %s', async (status, error, words) => {
    const { user } = await ready(refused(status, error))
    await user.type(field(/^Description/), 'They match')
    await user.type(field(/^Contact/), 'me')
    await user.click(button('Send combo'))
    const alert = await within(form()).findByRole('alert')
    expect(alert).toHaveTextContent(words)
    expect(within(alert).getByRole('link')).toHaveAttribute('href', 'mailto:contact@combo.skin')
    expectKept()
  })

  it('gives up after 15 seconds without an answer', async () => {
    await ready(deferred().reply)
    vi.useFakeTimers()
    fireEvent.click(button('Send combo'))
    await act(async () => vi.advanceTimersByTimeAsync(14_999))
    expect(button('Sending…')).toBeInTheDocument()
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(within(form()).getByRole('alert')).toHaveTextContent(FAILED)
  })

  // Criterion 5
  it('keeps the id for the same combo, and takes a new one after another pick or an edit', async () => {
    const { user, api } = await ready(...Array<Reply>(4).fill('network-error'))
    const send = async (times: number) => {
      await user.click(await within(form()).findByRole('button', { name: /^(Send combo|Try again)$/ }))
      await waitFor(() => expect(api.sent).toHaveLength(times))
      await within(form()).findByRole('alert')
    }
    await send(1)
    await send(2)
    await pick(user, /^Knife:/, 'karambit fade', 'Karambit | Fade')
    await send(3)
    await user.type(field(/^Contact/), 'me')
    await send(4)
    const ids = api.sent.map(({ body }) => body.id)
    expect(ids[1]).toBe(ids[0])
    expect(new Set(ids).size).toBe(3)
  })

  // Criterion 6
  it('hides the field that only programs fill in', async () => {
    const { user, api } = await ready(refused(422, 'refused'))
    const trap = form().querySelector<HTMLInputElement>('input[name="topic"]')!
    expect(trap).toHaveAttribute('tabindex', '-1')
    expect(trap).toHaveAttribute('autocomplete', 'off')
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull()
    fireEvent.change(trap, { target: { value: 'spam' } })
    await user.click(button('Send combo'))
    expect(api.sent[0].body.topic).toBe('spam')
    expect(await within(form()).findByRole('alert')).toHaveTextContent('Please email it to contact@combo.skin.')
  })

  // Criterion 7
  it('has no text about privacy', async () => {
    await openForm()
    expect(form()).not.toHaveTextContent(/privacy|personal data/i)
    expect(within(form()).queryByRole('link')).toBeNull()
  })
})

// Criterion 9: what a phone's keyboard and a long form would hide.
describe('on a phone', () => {
  const scrolledTo: Element[] = []
  const original = Element.prototype.scrollIntoView
  beforeEach(() => {
    scrolledTo.length = 0
    Element.prototype.scrollIntoView = function () {
      scrolledTo.push(this)
    }
  })
  afterEach(() => {
    Element.prototype.scrollIntoView = original
  })

  it('shows the field that brought the keyboard up, and the next one', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 })
    vi.stubGlobal('visualViewport', viewport)
    vi.stubGlobal('innerHeight', 800)
    const { user } = await openForm()
    await user.click(field(/^Contact/))
    expect(scrolledTo).toEqual([])
    viewport.height = 420
    viewport.dispatchEvent(new Event('resize'))
    expect(scrolledTo).toEqual([field(/^Contact/)])
    // The page under the keyboard moving isn't a reason to take a scrolled form back.
    viewport.dispatchEvent(new Event('scroll'))
    expect(scrolledTo).toHaveLength(1)
    act(() => field(/^Description/).focus())
    expect(scrolledTo.at(-1)).toBe(field(/^Description/))
    viewport.height = 800
    viewport.dispatchEvent(new Event('resize'))
    expect(scrolledTo).toHaveLength(2)
  })

  it('shows why nothing was sent, wherever the form was scrolled to', async () => {
    const { user } = await ready('network-error')
    await user.click(button('Send combo'))
    expect(scrolledTo).toContain(await within(form()).findByRole('alert'))
  })
})
