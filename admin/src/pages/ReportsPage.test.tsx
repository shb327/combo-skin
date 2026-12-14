import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FakeApi, error } from '../test/fakeApi'
import { renderApp } from '../test/render'

const when = (value: string) => new Date(value).toLocaleString()

function withReports() {
  const fake = new FakeApi().withSession()
  fake.reports.add(
    { description: 'An old one', status: 'done' },
    {
      description: 'The 3D view stays black.\nTwice.',
      contact: 'someone on Discord',
      browser: 'TestBrowser/1.0 (Test OS)',
      screen: { width: 1440, height: 900, scale: 2 },
      window: { width: 1440, height: 789, scale: null },
    },
    { description: 'The newest' },
  )
  return fake
}

const texts = () => screen.queryAllByRole('article').map((one) => one.querySelector('[data-text]')?.textContent)
const article = async (text: string | RegExp) => within((await screen.findByText(text)).closest('article')!)
const navLink = () => within(screen.getByRole('navigation', { name: 'Sections' })).getByRole('link', { name: /^Reports/ })

describe('the reports page', () => {
  it('shows new reports, newest first, with everything that was sent', async () => {
    renderApp('/reports', withReports())
    await waitFor(() => expect(texts()).toEqual(['The newest', 'The 3D view stays black.\nTwice.']))
    expect(document.title).toBe('Reports · Combo Skin admin')
    const one = await article(/stays black/)
    expect(one.getByText('someone on Discord')).toBeInTheDocument()
    expect(one.getByText('TestBrowser/1.0 (Test OS)')).toBeInTheDocument()
    expect(one.getByText('1440 × 900, scale 2')).toBeInTheDocument()
    expect(one.getByText('1440 × 789')).toBeInTheDocument()
    expect(one.getByText(when('2026-12-14T10:02:00Z'))).toBeInTheDocument()
    expect(one.getByText(/stays black/)).toHaveClass('whitespace-pre-wrap')
    const other = await article('The newest')
    expect(other.getByText('No contact')).toBeInTheDocument()
    expect(other.queryByText(/×/)).toBeNull()
  })

  it('filters by New, In progress, Done and All, and says how many are in progress', async () => {
    const { user } = renderApp('/reports', withReports())
    await waitFor(() => expect(texts()).toHaveLength(2))
    expect(screen.getByRole('button', { name: 'New' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(texts()).toEqual(['An old one']))
    await user.click(screen.getByRole('button', { name: 'In progress' }))
    expect(await screen.findByText('No reports in progress.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All' }))
    await waitFor(() => expect(texts()).toHaveLength(3))
    await user.click((await article('The newest')).getByRole('button', { name: 'Mark in progress' }))
    await user.click(await screen.findByRole('button', { name: 'In progress (1)' }))
    await waitFor(() => expect(texts()).toEqual(['The newest']))
  })

  it('says so when there is nothing', async () => {
    const { user } = renderApp('/reports', new FakeApi().withSession())
    expect(await screen.findByText('No new reports.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All' }))
    expect(await screen.findByText('No reports.')).toBeInTheDocument()
  })

  it('goes from new to in progress, to done, and back to new', async () => {
    const fake = withReports()
    const { user } = renderApp('/reports', fake)
    await user.click(await screen.findByRole('button', { name: 'All' }))
    await waitFor(() => expect(texts()).toHaveLength(3))
    const buttons = async () => (await article('The newest')).getAllByRole('button').map((one) => one.textContent)
    const press = async (name: string) => user.click((await article('The newest')).getByRole('button', { name }))
    const said = () => screen.getByRole('status').textContent

    expect(await buttons()).toEqual(['Mark in progress', 'Mark done', 'Delete'])
    expect((await article('The newest')).getByText('New')).toBeInTheDocument()
    expect(navLink()).toHaveTextContent('Reports2')
    await press('Mark in progress')
    await waitFor(async () => expect(await buttons()).toEqual(['Mark done', 'Mark new', 'Delete']))
    expect((await article('The newest')).getByText('In progress')).toBeInTheDocument()
    expect(said()).toBe('Marked in progress.')
    // Only new ones count.
    await waitFor(() => expect(navLink()).toHaveTextContent('Reports1'))
    await press('Mark done')
    await waitFor(async () => expect(await buttons()).toEqual(['Mark new', 'Delete']))
    expect(said()).toBe('Marked done.')
    await press('Mark new')
    await waitFor(async () => expect(await buttons()).toEqual(['Mark in progress', 'Mark done', 'Delete']))
    expect(said()).toBe('Marked new.')
    await waitFor(() => expect(navLink()).toHaveTextContent('Reports2'))
    const sent = fake.to('PATCH /admin/reports/{id}').map((one) => JSON.parse(one.body))
    expect(sent).toEqual([{ status: 'in_progress' }, { status: 'done' }, { status: 'new' }])
  })

  it('deletes a report after a confirmation', async () => {
    const fake = withReports()
    const { user } = renderApp('/reports', fake)
    await user.click((await article('The newest')).getByRole('button', { name: 'Delete' }))
    let dialog = await screen.findByRole('dialog', { name: 'Delete this report?' })
    expect(dialog).toHaveTextContent('backups')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(fake.to('DELETE /admin/reports/{id}')).toHaveLength(0)
    await user.click((await article('The newest')).getByRole('button', { name: 'Delete' }))
    dialog = await screen.findByRole('dialog', { name: 'Delete this report?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(texts()).toEqual(['The 3D view stays black.\nTwice.']))
    expect(screen.getByRole('status')).toHaveTextContent('Deleted.')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows why an action failed and keeps the report', async () => {
    const fake = withReports().next('PATCH /admin/reports/{id}', 'network-error')
    const { user } = renderApp('/reports', fake)
    await user.click((await article('The newest')).getByRole('button', { name: 'Mark done' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the API.')
    expect(texts()).toHaveLength(2)
  })

  it('takes a report that is already gone off the list', async () => {
    const fake = withReports()
    const { user } = renderApp('/reports', fake)
    await article('The newest')
    fake.reports.reports.shift()
    await user.click((await article('The newest')).getByRole('button', { name: 'Mark done' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This report was already deleted.')
    await waitFor(() => expect(texts()).toEqual(['The 3D view stays black.\nTwice.']))
  })

  it('loads 50 at a time', async () => {
    const fake = new FakeApi().withSession()
    fake.reports.add(...Array.from({ length: 60 }, () => ({})))
    const { user } = renderApp('/reports', fake)
    await waitFor(() => expect(texts()).toHaveLength(50))
    await user.click(screen.getByRole('button', { name: 'Show older' }))
    await waitFor(() => expect(texts()).toHaveLength(60))
    expect(new Set(texts()).size).toBe(60)
    expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull()
  })

  it('shows a failed load with a way to try again', async () => {
    const fake = withReports().next('GET /admin/reports', error(500, 'boom'))
    const { user } = renderApp('/reports', fake)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(texts()).toHaveLength(2))
  })

  // Criterion 26
  it('shows whatever was written as plain text', async () => {
    const nasty = [
      '<img src=x onerror="alert(1)"><script>alert(2)</script>',
      'javascript:alert(3) https://example.com/login [a](https://example.com)',
      '‮right to left‬ אבג',
    ]
    const fake = new FakeApi().withSession()
    fake.reports.add(...nasty.map((text) => ({ description: text, contact: text, browser: text })))
    renderApp('/reports', fake)
    await waitFor(() => expect(texts()).toEqual([...nasty].reverse()))
    for (const one of screen.getAllByRole('article')) {
      expect(one.querySelector('a, img, script, iframe, [href], [src]')).toBeNull()
      // Each text keeps its direction to itself.
      const written = [...one.querySelectorAll('[data-written]')]
      expect(written).toHaveLength(3)
      for (const element of written) expect(element.tagName === 'BDI' || element.closest('bdi')).toBeTruthy()
    }
  })
})

describe('collecting', () => {
  it('says when reports were last collected, and collects now', async () => {
    const fake = new FakeApi().withSession()
    fake.reports.waiting = [{ description: 'Just in' }]
    const { user } = renderApp('/reports', fake)
    expect(await screen.findByText(`Last collected ${when('2026-12-14T10:05:00Z')}.`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Collect now' }))
    await waitFor(() => expect(texts()).toEqual(['Just in']))
    expect(screen.getByText(`Last collected ${when('2026-12-14T11:30:00Z')}.`)).toBeInTheDocument()
    await waitFor(() => expect(navLink()).toHaveTextContent('Reports1'))
  })

  it.each([
    ['unreachable', "The inbox didn't answer."],
    ['refused', 'The inbox refused the token. Set the same one in Cloudflare and in api/.env.'],
    ['bad_answer', 'The inbox answered something unexpected.'],
    ['not_saved', "What was collected couldn't be saved in the database."],
  ] as const)('says why the last try failed: %s', async (code, text) => {
    const fake = new FakeApi().withSession()
    fake.reports.state.last_error = code
    renderApp('/reports', fake)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(screen.getByText(/Last collected/)).toBeInTheDocument()
  })

  it('says when it never collected, when it is off, and what it could not read', async () => {
    const fake = new FakeApi().withSession()
    fake.reports.state = { collecting: true, last_collected_at: null, last_error: null, unreadable: 2 }
    const { user } = renderApp('/reports', fake)
    expect(await screen.findByText('Nothing collected yet.')).toBeInTheDocument()
    expect(screen.getByText(/2 items in the inbox can't be read/)).toBeInTheDocument()
    fake.reports.state = { ...fake.reports.state, collecting: false, unreadable: 0 }
    await user.click(screen.getByRole('button', { name: 'Collect now' }))
    expect(await screen.findByText(/Collecting is off/)).toHaveTextContent('INBOX_URL and INBOX_TOKEN')
    expect(screen.queryByRole('button', { name: 'Collect now' })).toBeNull()
  })
})

describe('the count in the navigation', () => {
  it('follows each page that opens, and shows nothing for none', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp('/', fake)
    await screen.findByRole('heading', { name: 'Drafts' })
    expect(navLink()).toHaveTextContent(/^Reports$/)
    fake.reports.add({}, {})
    await user.click(screen.getByRole('link', { name: 'By gloves' }))
    await waitFor(() => expect(navLink()).toHaveTextContent('Reports2'))
  })

  it('asks on its own only once a page', async () => {
    const fake = new FakeApi().withSession()
    renderApp('/gloves', fake)
    await screen.findByRole('heading', { name: 'By gloves' })
    await waitFor(() => expect(fake.to('GET /admin/submissions/summary')).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(fake.to('GET /admin/submissions/summary')).toHaveLength(1)
  })
})
