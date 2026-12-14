import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FakeApi, error } from '../test/fakeApi'
import { copyOf } from '../test/fakeCatalog'
import { renderApp, where } from '../test/render'

const when = (value: string) => new Date(value).toLocaleString()
const VICE = { gloves: 'sport/vice', knife: 'karambit/doppler-ruby' }
const KIMONO = { gloves: 'specialist/crimson-kimono', knife: 'butterfly/vanilla' }

/** Vice with two messages, the newer one last in, and an older Crimson Kimono. */
function withSuggestions() {
  const fake = new FakeApi().withSession()
  fake.suggestions.add(
    { ...KIMONO },
    { ...VICE, description: 'Cleanest pink' },
    { ...VICE, description: 'The same pink.\nTwice.', contact: 'someone on Discord' },
  )
  return fake
}

const list = () => within(screen.getByRole('list', { name: 'Suggested pairs' }))
const entries = () => list().queryAllByRole('button', { name: /Gloves/ })
const entry = async (name: RegExp) =>
  within(await screen.findByRole('list', { name: 'Suggested pairs' })).findByRole('button', { name })
const row = async (name: RegExp) => within((await entry(name)).closest('li')!)
const open = () => within(screen.getByRole('article'))
const navLink = (name: string) =>
  within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('link', { name: new RegExp(`^${name}`) })

async function shown(...names: RegExp[]) {
  await screen.findByRole('list', { name: 'Suggested pairs' })
  await waitFor(() => {
    expect(entries()).toHaveLength(names.length)
    names.forEach((name, i) => expect(entries()[i]).toHaveAccessibleName(name))
  })
}

describe('the suggestions page', () => {
  it('shows one entry for each pair, newest first, and opens the first', async () => {
    renderApp('/suggestions', withSuggestions())
    await shown(/Sport Gloves \| Vice.*Karambit \| Doppler \(Ruby\)/, /Crimson Kimono.*Butterfly Knife \| Vanilla/)
    expect(document.title).toBe('Suggestions · Combo Skin admin')
    const [first, second] = entries()
    expect(first).toHaveTextContent('2 times')
    expect(second).not.toHaveTextContent('times')
    expect(first).toHaveAttribute('aria-current', 'true')
    const pictures = [...first.querySelectorAll('img')].map((one) => one.getAttribute('src'))
    expect(pictures).toEqual([copyOf('sport', 'vice'), copyOf('karambit', 'doppler-ruby')])

    const messages = open().getAllByRole('listitem')
    expect(messages).toHaveLength(2)
    expect(messages[0]).toHaveTextContent('The same pink.')
    expect(messages[0]).toHaveTextContent('someone on Discord')
    expect(messages[0]).toHaveTextContent(when('2026-12-14T10:03:00Z'))
    expect(within(messages[0]).getByText(/same pink/)).toHaveClass('whitespace-pre-wrap')
    expect(messages[1]).toHaveTextContent('No contact')
    expect(open().queryByText(/already have/)).toBeNull()
  })

  it('opens another pair', async () => {
    const { user } = renderApp('/suggestions', withSuggestions())
    await user.click(await entry(/Crimson Kimono/))
    expect(open().getByText('No description')).toBeInTheDocument()
    expect(entries().map((one) => one.getAttribute('aria-current'))).toEqual([null, 'true'])
  })

  it('links the gloves and the knife to their pages, and has nothing that makes a combo', async () => {
    renderApp('/suggestions', withSuggestions())
    await shown(/Vice/, /Kimono/)
    const links = open().getAllByRole('link')
    expect(links.map((one) => one.getAttribute('href'))).toEqual(['/gloves/sport/vice', '/knives/karambit/doppler-ruby'])
    const main = within(screen.getByRole('main'))
    const actions = main.getAllByRole('button').map((one) => one.textContent)
    expect(actions.filter((one) => /add|create|batch|publish/i.test(one ?? ''))).toEqual([])
  })

  it('resolves a pair with everything it showed, and opens the next', async () => {
    const fake = withSuggestions()
    const { user } = renderApp('/suggestions', fake)
    const vice = await row(/Vice/)
    const ids = fake.suggestions.sent.slice(0, 2).map((one) => one.id)
    await user.click(vice.getByRole('button', { name: 'Resolve' }))
    await shown(/Kimono/)
    expect(screen.getByRole('status')).toHaveTextContent('Resolved.')
    expect(JSON.parse(fake.to('POST /admin/suggestions/resolve')[0].body)).toEqual({ ids, resolved: true })
    expect(open().getByText('No description')).toBeInTheDocument()
    await waitFor(() => expect(navLink('Suggestions')).toHaveTextContent('Suggestions1'))
    expect(fake.store.combos).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Resolved' }))
    await shown(/Vice/)
    await user.click((await row(/Vice/)).getByRole('button', { name: 'Mark new' }))
    expect(await screen.findByText('No resolved suggestions.')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Marked new.')
    await waitFor(() => expect(navLink('Suggestions')).toHaveTextContent('Suggestions2'))
  })

  it('keeps a pair new for a message that came after the page loaded', async () => {
    const fake = withSuggestions()
    const { user } = renderApp('/suggestions', fake)
    const vice = await row(/Vice/)
    fake.suggestions.add({ ...VICE, description: 'Just now' })
    await user.click(vice.getByRole('button', { name: 'Resolve' }))
    await waitFor(() => expect(entries()[0]).toHaveTextContent('3 times'))
    await shown(/Vice/, /Kimono/)
    expect(open().getAllByRole('listitem')[0]).toHaveTextContent('Just now')
    expect(open().getAllByText(/Resolved/)).toHaveLength(2)
  })

  it('keeps the place in the list when an entry further down is resolved', async () => {
    const fake = withSuggestions()
    fake.suggestions.add({ gloves: 'specialist/fade', knife: 'karambit/vanilla' })
    const { user } = renderApp('/suggestions', fake)
    await user.click(await entry(/Vice/))
    await user.click((await row(/Vice/)).getByRole('button', { name: 'Resolve' }))
    await shown(/Fade/, /Kimono/)
    expect(entries()[1]).toHaveAttribute('aria-current', 'true')
    // Resolving another one leaves the open one open.
    await user.click((await row(/Fade/)).getByRole('button', { name: 'Resolve' }))
    await shown(/Kimono/)
    expect(entries()[0]).toHaveAttribute('aria-current', 'true')
  })

  it.each(['draft', 'published', 'unpublished'] as const)('says that a pair is there as a %s combo', async (status) => {
    const fake = withSuggestions()
    const combo = fake.store.add({ glove: VICE.gloves, knife: VICE.knife, rating: 9.4, status })
    const { user } = renderApp('/suggestions', fake)
    await shown(/Vice/, /Kimono/)
    expect(entries()[0]).toHaveTextContent('you have it')
    expect(entries()[1]).not.toHaveTextContent('you have it')
    const notice = open().getByText(/already have this combo/).closest('p')!
    expect(notice).toHaveTextContent(new RegExp(`${status}.*9\\.40`, 'i'))
    await user.click(within(notice).getByRole('link', { name: 'Open it' }))
    await screen.findByRole('heading', { name: 'Edit combo' })
    expect(where()).toBe(`/combos/${combo.id}`)
    await user.click(screen.getAllByRole('link', { name: 'Back' })[0])
    await shown(/Vice/, /Kimono/)
  })

  it('names a pair the catalog does not know as it was sent', async () => {
    const fake = new FakeApi().withSession()
    fake.suggestions.add({ gloves: 'karambit/doppler-ruby', knife: 'butterfly/vanilla' })
    const { user } = renderApp('/suggestions', fake)
    await screen.findByRole('list', { name: 'Suggested pairs' })
    // In its entry, and opened.
    expect(list().getAllByText('karambit / doppler-ruby')).toHaveLength(2)
    expect(open().getByText('Not in the catalog')).toBeInTheDocument()
    expect(open().getAllByRole('link').map((one) => one.getAttribute('href'))).toEqual(['/knives/butterfly/vanilla'])
    await user.click(list().getByRole('button', { name: 'Resolve' }))
    expect(await screen.findByText('No new suggestions.')).toBeInTheDocument()
  })

  it('says that a finish left the game', async () => {
    const fake = new FakeApi().withSession()
    fake.suggestions.add({ gloves: 'specialist/emerald-web', knife: 'butterfly/vanilla' })
    renderApp('/suggestions', fake)
    expect(await screen.findByText('No longer in the game')).toBeInTheDocument()
  })

  it('deletes one message after a confirmation, and the pair with its last', async () => {
    const fake = withSuggestions()
    const { user } = renderApp('/suggestions', fake)
    await shown(/Vice/, /Kimono/)
    const remove = async (answer: string) => {
      await user.click(open().getAllByRole('button', { name: 'Delete' })[0])
      const dialog = await screen.findByRole('dialog', { name: 'Delete this message?' })
      expect(dialog).toHaveTextContent('backups')
      await user.click(within(dialog).getByRole('button', { name: answer }))
    }
    await remove('Cancel')
    expect(fake.to('DELETE /admin/suggestions/{id}')).toHaveLength(0)
    await remove('Delete')
    await waitFor(() => expect(open().getAllByRole('listitem')).toHaveLength(1))
    expect(screen.getByRole('status')).toHaveTextContent('Deleted.')
    expect(open().getByText('Cleanest pink')).toBeInTheDocument()
    await remove('Delete')
    await shown(/Kimono/)
  })

  it('says so when there is nothing', async () => {
    const { user } = renderApp('/suggestions', new FakeApi().withSession())
    expect(await screen.findByText('No new suggestions.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All' }))
    expect(await screen.findByText('No suggestions.')).toBeInTheDocument()
  })

  it('shows resolved and new ones together under All', async () => {
    const fake = withSuggestions()
    fake.suggestions.add({ gloves: 'specialist/fade', knife: 'karambit/vanilla', resolved: true })
    const { user } = renderApp('/suggestions', fake)
    await shown(/Vice/, /Kimono/)
    await user.click(screen.getByRole('button', { name: 'All' }))
    await shown(/Fade/, /Vice/, /Kimono/)
    expect(entries()[0]).toHaveTextContent('resolved')
    expect((await row(/Fade/)).getByRole('button', { name: 'Mark new' })).toBeInTheDocument()
    expect((await row(/Vice/)).getByRole('button', { name: 'Resolve' })).toBeInTheDocument()
  })

  it('loads 50 pairs at a time, and says when messages are left out', async () => {
    const fake = new FakeApi().withSession()
    fake.suggestions.add(...Array.from({ length: 60 }, (_, i) => ({ gloves: `gloves/f${i}`, knife: 'karambit/vanilla' })))
    fake.suggestions.add(...Array.from({ length: 65 }, () => VICE))
    const { user } = renderApp('/suggestions', fake)
    const rows = () => list().getAllByRole('button', { name: 'Resolve' })
    await waitFor(() => expect(rows()).toHaveLength(50))
    expect(open().getByText('The 50 newest of 65 messages.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show older' }))
    await waitFor(() => expect(rows()).toHaveLength(61))
    expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull()
  })

  it('shows why an action or a load failed', async () => {
    const fake = withSuggestions().next('POST /admin/suggestions/resolve', 'network-error')
    fake.next('GET /admin/suggestions', error(500, 'boom'))
    const { user } = renderApp('/suggestions', fake)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await shown(/Vice/, /Kimono/)
    await user.click((await row(/Vice/)).getByRole('button', { name: 'Resolve' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the API.')
    expect(entries()).toHaveLength(2)
  })

  it('takes a message that is already gone off the page', async () => {
    const fake = withSuggestions()
    const { user } = renderApp('/suggestions', fake)
    await shown(/Vice/, /Kimono/)
    fake.suggestions.sent.shift()
    await user.click(open().getAllByRole('button', { name: 'Delete' })[0])
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This message was already deleted.')
    await waitFor(() => expect(open().getAllByRole('listitem')).toHaveLength(1))
  })

  it('shows whatever was written as plain text', async () => {
    const nasty = [
      '<img src=x onerror="alert(1)"><script>alert(2)</script>',
      'javascript:alert(3) https://example.com/login [a](https://example.com)',
      '‮right to left‬ אבג',
    ]
    const fake = new FakeApi().withSession()
    fake.suggestions.add(...nasty.map((text) => ({ ...VICE, description: text, contact: text })))
    renderApp('/suggestions', fake)
    await shown(/Vice/)
    const messages = open().getAllByRole('listitem')
    const texts = messages.map((one) => one.querySelector('[data-text]')?.textContent)
    expect(texts).toEqual([...nasty].reverse())
    for (const one of messages) {
      expect(one.querySelector('a, img, script, iframe, [href], [src]')).toBeNull()
      const written = [...one.querySelectorAll('[data-written]')]
      expect(written).toHaveLength(2)
      for (const element of written) expect(element.tagName).toBe('BDI')
    }
  })
})

describe('collecting', () => {
  it('is on this page too, and brings both numbers up to date', async () => {
    const fake = new FakeApi().withSession()
    fake.reports.waiting = [{ description: 'Just in' }]
    const { user } = renderApp('/suggestions', fake)
    await screen.findByText('No new suggestions.')
    expect(screen.getByText(`Last collected ${when('2026-12-14T10:05:00Z')}.`)).toBeInTheDocument()
    fake.suggestions.add(VICE)
    await user.click(screen.getByRole('button', { name: 'Collect now' }))
    await shown(/Vice/)
    await waitFor(() => expect(navLink('Suggestions')).toHaveTextContent(/^Suggestions1$/))
    expect(navLink('Reports')).toHaveTextContent(/^Reports1$/)
  })

  it('says why it failed, with a mark at both entries of the navigation', async () => {
    const fake = new FakeApi().withSession()
    fake.reports.state.last_error = 'refused'
    renderApp('/suggestions', fake)
    expect(await screen.findByRole('alert')).toHaveTextContent('The inbox refused the token.')
    for (const name of ['Suggestions', 'Reports']) {
      expect(navLink(name)).toHaveTextContent(new RegExp(`^${name}!$`))
      expect(within(navLink(name)).getByText('!')).toHaveAttribute('title', 'Collecting failed')
    }
  })

  it('has no mark while collecting is off', async () => {
    const fake = new FakeApi().withSession()
    fake.reports.state = { ...fake.reports.state, collecting: false, last_error: 'refused' }
    renderApp('/suggestions', fake)
    expect(await screen.findByText(/Collecting is off/)).toBeInTheDocument()
    expect(navLink('Suggestions')).toHaveTextContent(/^Suggestions$/)
  })
})
