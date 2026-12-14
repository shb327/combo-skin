/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deferred, fakeApi, json, pagesFallback, refused, stored, type Reply } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { stubMatchMedia } from '@/test/viewer'

const row = () => screen.getByRole('button', { name: 'Report a Bug' })
const form = () => screen.getByRole('dialog', { name: 'Report a Bug' })
const text = () => within(form()).getByRole<HTMLTextAreaElement>('textbox', { name: 'What went wrong?' })
const contact = () => within(form()).getByRole<HTMLInputElement>('textbox', { name: /^Contact/ })
const button = (name: string) => within(form()).getByRole('button', { name })
const FAILED = "Your report wasn't sent. Check your connection and try again. Nothing you typed is lost."

/** The home page with the form open, the next requests answered with `replies`. */
async function openForm(...replies: Reply[]) {
  const user = userEvent.setup()
  const api = fakeApi()
  const site = renderSite('/', { api })
  await act(async () => {})
  api.reply(...replies)
  await user.click(row())
  return { user, api, site }
}

async function write(user: ReturnType<typeof userEvent.setup>, words = 'It broke', reach = '') {
  await user.type(text(), words)
  if (reach) await user.type(contact(), reach)
}

/** Whether leaving the page now would ask first. */
function asksBeforeLeaving() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Report a Bug', () => {
  it('opens a window from its row', async () => {
    await openForm()
    expect(form()).toHaveAttribute('open')
    expect(within(form()).getByRole('heading', { name: 'Report a Bug' })).toBeInTheDocument()
    expect(text()).toBeRequired()
    expect(contact()).not.toBeRequired()
    const policy = within(form()).getByRole('link', { name: 'Privacy Policy' })
    // A new tab, so nothing typed is lost.
    expect(policy).toHaveAttribute('href', '/privacy')
    expect(policy).toHaveAttribute('target', '_blank')
    expect(form()).toHaveTextContent('We also get your browser, operating system, and screen and window size.')
  })

  // Criterion 2
  it.each([
    ['nothing', ''],
    ['a contact alone', 'me on Discord'],
  ])('sends nothing with %s', async (_, reach) => {
    const { user, api } = await openForm()
    if (reach) await user.type(contact(), reach)
    await user.click(button('Send report'))
    expect(api.sent).toEqual([])
    expect(text()).toHaveAttribute('aria-invalid', 'true')
    expect(text()).toHaveAccessibleDescription('Tell us what went wrong.')
    expect(text()).toHaveFocus()
    expect(contact()).not.toHaveAttribute('aria-invalid', 'true')
    // The mark goes as soon as there is something.
    await user.type(text(), 'x')
    expect(text()).not.toHaveAttribute('aria-invalid', 'true')
    expect(within(form()).queryByText('Tell us what went wrong.')).toBeNull()
  })

  it('takes spaces alone for nothing', async () => {
    const { user, api } = await openForm()
    await user.type(text(), '   ')
    await user.click(button('Send report'))
    expect(api.sent).toEqual([])
    expect(text()).toHaveAttribute('aria-invalid', 'true')
  })

  // Criterion 3
  it('sends the report with the browser’s sizes', async () => {
    vi.stubGlobal('devicePixelRatio', 2.0000001)
    const { user, api } = await openForm(stored())
    await write(user, 'It broke{Enter}twice', ' me on Discord ')
    await user.click(button('Send report'))
    expect(api.sent).toHaveLength(1)
    const [{ url, type, body }] = api.sent
    expect(url).toBe('http://localhost:3000/api/submissions/bug')
    expect(type).toBe('application/json')
    expect(body).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
      description: 'It broke\ntwice',
      contact: 'me on Discord',
      screen: { width: screen_().width, height: screen_().height, scale: 2 },
      window: { width: window.innerWidth, height: window.innerHeight },
      topic: '',
    })
    expect(api.requests.at(-1)).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' })
  })

  it('sends once, however often it is asked', async () => {
    const answer = deferred()
    const { user, api } = await openForm(answer.reply)
    await write(user, 'It broke', 'me')
    await user.keyboard('{Enter}')
    expect(button('Sending…')).toHaveAttribute('aria-disabled', 'true')
    expect(text()).toHaveAttribute('readonly')
    await user.click(button('Sending…'))
    fireEvent.submit(form().querySelector('form')!)
    expect(api.sent).toHaveLength(1)
    await act(async () => answer.resolve(stored()))
    expect(api.sent).toHaveLength(1)
  })

  it('hides the field that only programs fill in', async () => {
    const { user, api } = await openForm(refused(422, 'refused'))
    const trap = form().querySelector<HTMLInputElement>('input[name="topic"]')!
    expect(trap).toHaveAttribute('tabindex', '-1')
    expect(trap).toHaveAttribute('autocomplete', 'off')
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull()
    await write(user)
    fireEvent.change(trap, { target: { value: 'spam' } })
    await user.click(button('Send report'))
    expect(api.sent[0].body.topic).toBe('spam')
    expect(await within(form()).findByRole('alert')).toHaveTextContent('Please email it to contact@combo.skin.')
  })

  // Criterion 4
  it('says the report is in only once the inbox has stored it', async () => {
    const answer = deferred()
    const { user } = await openForm(answer.reply)
    await write(user)
    await user.click(button('Send report'))
    expect(within(form()).queryByText('Thanks, your report is in')).toBeNull()
    await act(async () => answer.resolve(stored()))
    expect(within(form()).getByText('Thanks, your report is in')).toBeInTheDocument()
    expect(within(form()).getByRole('status')).toHaveTextContent('Thanks, your report is in')
    expect(button('Done')).toHaveFocus()
    expect(within(form()).queryByRole('textbox')).toBeNull()
    await user.click(button('Done'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['the site’s page instead of the inbox', pagesFallback()],
    ['another page with 201', new Response('<html>', { status: 201, headers: { 'Content-Type': 'text/html' } })],
    ['200 with the right words', json({ status: 'stored' })],
    ['201 with others', json({ status: 'ok' }, 201)],
    ['no such file', json({}, 404)],
    ['a refused method', new Response('', { status: 405 })],
    ['a failing inbox', refused(503, 'unavailable')],
    ['an error', new Response('oops', { status: 500 })],
    // Criterion 5
    ['no connection', 'network-error' as const],
  ])('says it was not sent: %s', async (_, reply) => {
    const { user } = await openForm(reply, stored())
    await write(user, 'It broke', 'me')
    await user.click(button('Send report'))
    expect(await within(form()).findByRole('alert')).toHaveTextContent(FAILED)
    expect(text()).toHaveValue('It broke')
    expect(contact()).toHaveValue('me')
    expect(within(form()).queryByText('Thanks, your report is in')).toBeNull()
    await user.click(button('Try again'))
    expect(await within(form()).findByText('Thanks, your report is in')).toBeInTheDocument()
  })

  it.each([
    [429, 'visitor_limit', "You've sent several reports in the last hour. Try again later, or email contact@combo.skin."],
    [429, 'daily_limit', "We can't take your report here right now. Please email it to contact@combo.skin."],
    [503, 'inbox_full', "We can't take your report here right now. Please email it to contact@combo.skin."],
  ])('says why for %i %s', async (status, error, words) => {
    const { user } = await openForm(refused(status, error))
    await write(user)
    await user.click(button('Send report'))
    const alert = await within(form()).findByRole('alert')
    expect(alert).toHaveTextContent(words)
    expect(within(alert).getByRole('link')).toHaveAttribute('href', 'mailto:contact@combo.skin')
    expect(text()).toHaveValue('It broke')
  })

  it('gives up after 15 seconds without an answer', async () => {
    const answer = deferred()
    const { user, api } = await openForm(answer.reply)
    await write(user)
    vi.useFakeTimers()
    fireEvent.click(button('Send report'))
    await act(async () => vi.advanceTimersByTimeAsync(14_999))
    expect(button('Sending…')).toBeInTheDocument()
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(within(form()).getByRole('alert')).toHaveTextContent(FAILED)
    expect(api.signals.at(-1)!.aborted).toBe(true)
    // A late answer changes nothing.
    await act(async () => answer.resolve(stored()))
    expect(button('Try again')).toBeInTheDocument()
  })

  // Criterion 6
  it('keeps the id for the same report, and takes a new one after a change', async () => {
    const { user, api } = await openForm('network-error', 'network-error', 'network-error')
    await write(user)
    await user.click(button('Send report'))
    await user.click(await within(form()).findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.sent).toHaveLength(2))
    await user.type(text(), '!')
    await user.click(await within(form()).findByRole('button', { name: /Try again|Send report/ }))
    await waitFor(() => expect(api.sent).toHaveLength(3))
    const [first, second, third] = api.sent.map(({ body }) => body.id)
    expect(second).toBe(first)
    expect(third).not.toBe(first)
  })

  // Criterion 7
  it.each([
    ['Close', (user: ReturnType<typeof userEvent.setup>) => user.click(button('Close'))],
    ['Cancel', (user: ReturnType<typeof userEvent.setup>) => user.click(button('Cancel'))],
    ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['a click outside', (user: ReturnType<typeof userEvent.setup>) => user.click(form())],
  ])('%s closes it, keeps what was typed and gives the focus back to the row', async (_, close) => {
    const { user, site } = await openForm()
    await write(user, 'It broke', 'me')
    await close(user)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(row()).toHaveFocus()
    // Also after another page of the site.
    act(() => site.navigate('/gloves'))
    act(() => site.navigate('/'))
    await user.click(row())
    expect(text()).toHaveValue('It broke')
    expect(contact()).toHaveValue('me')
  })

  it('stays open for a press that starts inside and ends outside', async () => {
    const { user } = await openForm()
    await user.pointer([{ keys: '[MouseLeft>]', target: text() }, { target: form() }, { keys: '[/MouseLeft]', target: form() }])
    expect(form()).toBeInTheDocument()
  })

  it('is empty again after a report was sent', async () => {
    const { user } = await openForm(stored())
    await write(user, 'It broke', 'me')
    await user.click(button('Send report'))
    await user.click(await within(form()).findByRole('button', { name: 'Close' }))
    await user.click(row())
    expect(text()).toHaveValue('')
    expect(contact()).toHaveValue('')
    expect(within(form()).queryByRole('alert')).toBeNull()
  })

  it('goes on sending when it is closed, and shows what came of it', async () => {
    const answer = deferred()
    const { user, api } = await openForm(answer.reply)
    await write(user)
    await user.click(button('Send report'))
    await user.keyboard('{Escape}')
    await act(async () => answer.resolve(stored()))
    await user.click(row())
    expect(within(form()).getByText('Thanks, your report is in')).toBeInTheDocument()
    expect(api.sent).toHaveLength(1)
  })

  it('asks before leaving the page with unsent text only', async () => {
    const { user } = await openForm(stored())
    expect(asksBeforeLeaving()).toBe(false)
    await write(user)
    expect(asksBeforeLeaving()).toBe(true)
    await user.clear(text())
    expect(asksBeforeLeaving()).toBe(false)
    await write(user)
    await user.click(button('Send report'))
    await within(form()).findByText('Thanks, your report is in')
    expect(asksBeforeLeaving()).toBe(false)
  })

  // Criterion 8
  it('starts in the first field, or on a touch screen on the title', async () => {
    const { user } = await openForm()
    expect(text()).toHaveFocus()
    await user.keyboard('{Escape}')
    stubMatchMedia((query) => query.includes('hover: none'))
    await user.click(row())
    expect(within(form()).getByRole('heading', { name: 'Report a Bug' })).toHaveFocus()
  })

  it('stops the page behind from scrolling, and lets it again', async () => {
    const { user } = await openForm()
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(document.documentElement).toHaveClass('form-open')
    await user.keyboard('{Escape}')
    expect(document.documentElement.style.overflow).toBe('')
    expect(document.documentElement).not.toHaveClass('form-open')
  })

  it('closes when its page is left', async () => {
    const { site } = await openForm()
    act(() => site.navigate('/gloves'))
    expect(document.documentElement).not.toHaveClass('form-open')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Criterion 9: the keyboard of a phone takes the bottom of the screen.
  it('keeps to the space a phone’s keyboard leaves', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 })
    vi.stubGlobal('visualViewport', viewport)
    vi.stubGlobal('innerHeight', 800)
    await openForm()
    const contents = form().querySelector<HTMLElement>('[data-contents]')!
    expect(contents.style.height).toBe('')
    Object.assign(viewport, { height: 420, offsetTop: 60 })
    viewport.dispatchEvent(new Event('resize'))
    expect(contents.style.height).toBe('420px')
    expect(contents.style.transform).toBe('translateY(60px)')
    Object.assign(viewport, { height: 800, offsetTop: 0 })
    viewport.dispatchEvent(new Event('resize'))
    expect(contents.style.height).toBe('')
    expect(contents.style.transform).toBe('')
    // Zooming in shrinks it too, and is no keyboard.
    Object.assign(viewport, { height: 400, scale: 2 })
    viewport.dispatchEvent(new Event('resize'))
    expect(contents.style.height).toBe('')
  })

  it('moves nothing', () => {
    for (const file of ['ReportBug.tsx', '../forms/FormWindow.tsx', '../forms/fields.tsx']) {
      const source = readFileSync(new URL(file, import.meta.url), 'utf8')
      expect(source, file).not.toMatch(/\banimate-|\btransition-(?!colors)|\btransition\b(?!-)/)
    }
  })
})

/** The global `screen`, which Testing Library's shadows here. */
function screen_() {
  return window.screen
}
