import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeApi, error } from '../test/fakeApi'
import { renderApp, where } from '../test/render'

const ADDRESS = '/stats/summary?first=2026-11-24&last=2026-12-23'
const open = (path = '/stats', fake = new FakeApi().withSession()) => renderApp(path, fake)
const sheet = () => screen.findByRole('article')
const period = (name: string) => screen.getByText(name, { selector: 'dialog p' })
const make = () => screen.getByRole('button', { name: 'Make the report' })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

async function openDialog(fake?: FakeApi) {
  const app = open('/stats', fake)
  await screen.findByRole('button', { name: /Combo views$/ })
  await app.user.click(screen.getByRole('button', { name: 'Make a report' }))
  return { ...app, dialog: screen.getByRole('dialog', { name: 'Make a report' }) }
}

describe('the dialog', () => {
  it('opens on the 30 days ending yesterday, and takes 7 and 90', async () => {
    const { user, fake } = await openDialog()
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toHaveAttribute('aria-pressed', 'true')
    expect(period('24 November to 23 December 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Last 90 days' }))
    expect(period('25 September to 23 December 2026')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Last 7 days' }))
    expect(period('17 to 23 December 2026')).toBeInTheDocument()
    await user.click(make())
    await sheet()
    expect(where()).toBe('/stats/summary?first=2026-12-17&last=2026-12-23')
    expect(new URL(fake.to('GET /admin/stats/summary')[0].url).search).toBe('?first=2026-12-17&last=2026-12-23')
  })

  it('takes two dates, and refuses a wrong period', async () => {
    const { user } = await openDialog()
    await user.click(screen.getByRole('button', { name: 'Two dates' }))
    const [first, last] = [screen.getByLabelText('First day'), screen.getByLabelText('Last day')]
    fireEvent.change(first, { target: { value: '2026-12-01' } })
    fireEvent.change(last, { target: { value: '2026-12-15' } })
    expect(period('1 to 15 December 2026')).toBeInTheDocument()
    fireEvent.change(last, { target: { value: '2026-11-30' } })
    expect(screen.getByText('The first day is after the last.')).toBeInTheDocument()
    expect(make()).toBeDisabled()
    fireEvent.change(last, { target: { value: '2026-12-24' } })
    expect(screen.getByText('The last day can be yesterday at the latest.')).toBeInTheDocument()
    expect(make()).toBeDisabled()
    fireEvent.change(last, { target: { value: '' } })
    expect(screen.getByText('Pick both days.')).toBeInTheDocument()
  })

  it('says what the period is compared with', async () => {
    const { user } = await openDialog()
    // Counting began on 15 November.
    expect(screen.getByText(/^The period before this one wasn't fully counted/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Last 7 days' }))
    expect(screen.getByText('Compared with 10 to 16 December 2026.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Last 90 days' }))
    expect(screen.getByText('Counting started on 15 November 2026. The days before it stay empty.')).toBeInTheDocument()
  })

  it('says when nothing was counted yet', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.empty()
    await openDialog(fake)
    expect(screen.getByText('Nothing was counted yet.')).toBeInTheDocument()
  })

  it('takes the visits, and refuses what it cannot read', async () => {
    const { user, fake } = await openDialog()
    await user.type(screen.getByLabelText('Top countries'), 'Germany 412{enter}Poland')
    await user.click(make())
    expect(screen.getByLabelText('Top countries')).toBeInvalid()
    expect(screen.getByLabelText('Top countries')).toHaveAccessibleDescription('Can’t read “Poland”.')
    expect(where()).toBe('/stats')
    await user.type(screen.getByLabelText('Top countries'), ' 100')
    await user.click(make())
    expect(screen.getByLabelText('All visits')).toHaveAccessibleDescription('Add all visits, for the percentages.')
    await user.type(screen.getByLabelText('All visits'), '1,000')
    await user.type(screen.getByLabelText('Devices'), 'Desktop 620')
    await user.click(make())
    const visits = within(await sheet()).getByRole('region', { name: 'Where visitors come from' })
    expect(visits).toHaveTextContent('1,000Visits')
    expect(within(visits).getAllByRole('listitem').map((one) => one.textContent)).toEqual([
      'Germany41%',
      'Poland10%',
      'Desktop62%',
    ])
    expect(within(visits).queryByText('Traffic sources')).toBeNull()
    // They are not sent anywhere, or put in the address.
    expect(where()).toBe(ADDRESS)
    expect(JSON.stringify(fake.requests)).not.toContain('Germany')
  })

  it('closes without a report', async () => {
    const { user } = await openDialog()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Make a report' }))
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(where()).toBe('/stats')
  })
})

describe('the report', () => {
  it('has the period, the numbers, the library and the lists', async () => {
    open(ADDRESS)
    const page = await sheet()
    const inside = within(page)
    expect(document.title).toBe('Combo Skin, 24 November to 23 December 2026')
    expect(inside.getByRole('heading', { level: 1 })).toHaveTextContent('24 November to 23 December 2026')
    expect(inside.getByAltText('Combo Skin')).toBeInTheDocument()
    expect(page).toHaveTextContent('Site summary · combo.skin')
    expect(within(inside.getByRole('list', { name: 'Totals' })).getAllByRole('listitem').map((one) => one.textContent)).toEqual([
      '1,500Finish pages opened▲ 50%',
      '12,345Combos looked at▼ 50%',
      '803D viewsNo change',
      '40Playground opensNone before',
      '7SearchesNone before',
    ])
    expect(page).toHaveTextContent('Compared with the 30 days before.')
    expect(page).toHaveTextContent('4,340 combos')
    expect(page).toHaveTextContent('94 glove finishes')
    expect(page).toHaveTextContent('576 knife finishes')
    expect(inside.getByRole('heading', { name: 'Combos looked at per day' })).toBeInTheDocument()
    expect(page.querySelectorAll('[data-bar]')).toHaveLength(30)
    const rows = (name: string) =>
      within(inside.getByRole('region', { name })).getAllByRole('listitem').map((one) => one.textContent)
    expect(rows('Top combos by views')[0]).toBe('ViceSport GlovesDoppler (Ruby)Karambit1,234')
    expect(rows('Top combos by 3D views')[0]).toBe('Crimson KimonoSpecialist GlovesDoppler (Ruby)Karambit9')
    expect(rows('Top gloves by views')).toEqual(['ViceSport Gloves40', 'Crimson KimonoSpecialist Gloves20'])
    expect(rows('Top gloves by 3D views')).toEqual(['Crimson KimonoSpecialist Gloves9', 'ViceSport Gloves5'])
    expect(rows('Top knives by views')).toEqual(['Doppler (Ruby)Karambit60'])
    expect(rows('Top knives by 3D views')).toEqual(['Doppler (Ruby)Karambit14'])
    const pictures = inside.getByRole('region', { name: 'Top combos by views' }).querySelectorAll('img')
    expect([...pictures].map((one) => one.getAttribute('src'))).toEqual([expect.stringMatching(/640\.webp$/)])
    expect(inside.queryByText('Where visitors come from')).toBeNull()
    expect(page).toHaveTextContent('Made on 24 December 2026')
  })

  it('keeps to its longest lists', async () => {
    const fake = new FakeApi().withSession()
    const { combos, gloves } = fake.stats.lists
    combos.by_views = Array.from({ length: 10 }, (_, i) => ({ ...combos.by_views[0], id: `combo${i}` }))
    gloves.by_views = Array.from({ length: 10 }, (_, i) => ({ ...gloves.by_views[0], finish_slug: `finish-${i}` }))
    open(ADDRESS, fake)
    const inside = within(await sheet())
    const count = (name: string) => within(inside.getByRole('region', { name })).getAllByRole('listitem').length
    expect(count('Top combos by views')).toBe(3)
    expect(count('Top gloves by views')).toBe(5)
  })

  it('says why no change is shown', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.report.before = null
    open(ADDRESS, fake)
    const page = await sheet()
    expect(page).toHaveTextContent("No change is shown: the period before this one wasn't fully counted.")
    expect(page).not.toHaveTextContent(/▲|▼|None before/)
  })

  it('says when counting started, and shades the days before it', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.countedFrom = '2026-12-14'
    fake.stats.report.before = null
    open(ADDRESS, fake)
    const page = await sheet()
    expect(page).toHaveTextContent('Counting started on 14 December 2026, so these are the numbers of 10 of the 30 days.')
    expect(page).toHaveTextContent('Not counted before 14 December')
    expect(page.querySelectorAll('[data-bar]')).toHaveLength(10)
  })

  it('has a period that ended before counting started', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.countedFrom = '2026-12-24'
    fake.stats.report.before = null
    open(ADDRESS, fake)
    expect(await sheet()).toHaveTextContent('Counting started on 24 December 2026, after this period.')
  })

  it('has nothing counted at all', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.empty().report.before = null
    open(ADDRESS, fake)
    const page = await sheet()
    expect(page).toHaveTextContent('Nothing was counted yet.')
    expect(within(page).getAllByText('None in this period.')).toHaveLength(6)
  })

  it('marks the days that are not final and names the full ones', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.days = { '2026-12-01': { full: true }, '2026-12-05': { full: true }, '2026-12-23': { unfinished: true } }
    open(ADDRESS, fake)
    const page = await sheet()
    expect(page.querySelectorAll('[data-unfinished]')).toHaveLength(1)
    expect(page).toHaveTextContent('Striped: 23 December is not final yet.')
    expect(page).toHaveTextContent('Counting stopped early on 1 December, 5 December, so the real numbers are higher.')
  })

  it('counts the full days rather than naming a long row of them', async () => {
    const fake = new FakeApi().withSession()
    for (let i = 1; i <= 9; i += 1) fake.stats.days[`2026-12-0${i}`] = { full: true, unfinished: true }
    open(ADDRESS, fake)
    const page = await sheet()
    expect(page).toHaveTextContent('Counting stopped early on 9 days, so the real numbers are higher.')
    expect(page).toHaveTextContent('Striped: these days are not final yet.')
  })

  it('goes by week once it is long', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.countedFrom = '2026-06-10'
    open('/stats/summary?first=2026-06-01&last=2026-12-23', fake)
    const page = await sheet()
    expect(within(page).getByRole('heading', { name: 'Combos looked at per week' })).toBeInTheDocument()
    expect(page).toHaveTextContent('The last bar has 3 days.')
    expect(page).toHaveTextContent('Not counted before 10 June')
  })

  it('prints once its pictures are there', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    const { user } = open(ADDRESS)
    const page = await sheet()
    await user.click(screen.getByRole('button', { name: 'Save as PDF' }))
    expect(print).not.toHaveBeenCalled()
    const [first, ...others] = page.querySelectorAll('img')
    fireEvent.error(first)
    others.forEach((one) => fireEvent.load(one))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    complete.mockReturnValue(true)
    await user.click(screen.getByRole('button', { name: 'Save as PDF' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2))
    vi.unstubAllGlobals()
  })

  it('goes back to Stats', async () => {
    const { user } = open(ADDRESS)
    await sheet()
    await user.click(screen.getByRole('link', { name: 'Back to Stats' }))
    expect(await screen.findByRole('heading', { name: 'Stats' })).toBeInTheDocument()
    expect(document.title).toBe('Stats · Combo Skin admin')
  })

  it.each(['', '?first=2026-12-23&last=2026-12-01', '?first=2026-12-01&last=2026-12-24', '?first=x&last=y'])(
    'refuses a wrong period without asking the API: %s',
    async (query) => {
      const { fake } = open(`/stats/summary${query}`)
      expect(await screen.findByRole('alert')).toHaveTextContent('No report for this address.')
      expect(screen.getByRole('link', { name: 'Back to Stats' })).toHaveAttribute('href', '/stats')
      expect(screen.queryByRole('button', { name: 'Save as PDF' })).toBeNull()
      expect(fake.to('GET /admin/stats/summary')).toHaveLength(0)
    },
  )

  it('says when the API fails, and tries again', async () => {
    const fake = new FakeApi().withSession()
    fake.next('GET /admin/stats/summary', error(500, 'broken'))
    const { user } = open(ADDRESS, fake)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await sheet()).toBeInTheDocument()
  })

  it('needs a login', async () => {
    open(ADDRESS, new FakeApi())
    expect(await screen.findByLabelText('Username')).toBeInTheDocument()
    expect(where()).toBe(`/login?next=${encodeURIComponent(ADDRESS)}`)
  })
})
