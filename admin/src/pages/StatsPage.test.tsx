import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FakeApi, error } from '../test/fakeApi'
import { copyOf } from '../test/fakeCatalog'
import { renderApp } from '../test/render'

const when = (value: string) => new Date(value).toLocaleString()
const open = (fake = new FakeApi().withSession()) => renderApp('/stats', fake)
const box = (name: string) => screen.findByRole('button', { name: new RegExp(`^[\\d,]+ ${name}$`) })
const list = (name: string) => within(screen.getByRole('region', { name }))
const rows = (name: string) => list(name).getAllByRole('listitem')
const bars = () => [...document.querySelectorAll('[data-bar]')]

describe('the stats page', () => {
  it('opens on 30 days of combo views', async () => {
    const { fake } = open()
    expect(await box('Combo views')).toHaveAttribute('aria-pressed', 'true')
    expect(document.title).toBe('Stats · Combo Skin admin')
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '465 Combo views' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '60 Item page views' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Combo views per day' })).toBeInTheDocument()
    expect(bars()).toHaveLength(30)
    expect(fake.to('GET /admin/stats').map((one) => new URL(one.url).search)).toEqual(['?range=30'])
  })

  it('follows the range, by week once it is long', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.counted = 140
    const { user } = open(fake)
    await box('Combo views')
    await user.click(screen.getByRole('button', { name: '7 days' }))
    await waitFor(() => expect(bars()).toHaveLength(7))
    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(await screen.findByRole('heading', { name: 'Combo views per week' })).toBeInTheDocument()
    expect(bars()).toHaveLength(20)
    expect(screen.getByText('The paler bar is this week, still counting.')).toBeInTheDocument()
    expect(fake.to('GET /admin/stats').map((one) => new URL(one.url).searchParams.get('range'))).toEqual(['30', '7', 'all'])
  })

  it('shows the box that is chosen', async () => {
    const { user } = open()
    await user.click(await box('Searches'))
    expect(await box('Searches')).toHaveAttribute('aria-pressed', 'true')
    expect(await box('Combo views')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('heading', { name: 'Searches per day' })).toBeInTheDocument()
    await user.click(await box('3D views'))
    expect(screen.getByText('Nothing counted in this range.')).toBeInTheDocument()
    expect(bars()).toHaveLength(0)
  })

  it('says a bar’s number when it is pointed at', async () => {
    const { user } = open()
    await box('Combo views')
    await user.hover(bars()[9])
    expect(screen.getByRole('tooltip')).toHaveTextContent('10 · 4 Dec')
    await user.hover(bars()[29])
    expect(screen.getByRole('tooltip')).toHaveTextContent('30 · 24 Dec, so far')
    await user.unhover(bars()[29])
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('marks unfinished and full days', async () => {
    const fake = new FakeApi().withSession()
    const { user } = open(fake)
    expect(await screen.findByText('The paler bar is today, still counting.')).toBeInTheDocument()
    expect(screen.queryByText(/limit was reached/)).toBeNull()
    fake.stats.days = { '2026-12-20': { full: true }, '2026-12-23': { unfinished: true } }
    await user.click(screen.getByRole('button', { name: '7 days' }))
    expect(await screen.findByText(/limit was reached/)).toBeInTheDocument()
    expect(document.querySelectorAll('[data-full]')).toHaveLength(1)
    expect(screen.getByText("The paler bars aren't final yet.")).toBeInTheDocument()
    expect(document.querySelectorAll('[data-unfinished]')).toHaveLength(2)
  })

  it('lists what is most popular, by views or by 3D views, with links', async () => {
    const { user } = open()
    await box('Combo views')
    const links = (name: string) => list(name).getAllByRole('link').map((one) => one.getAttribute('href'))
    expect(links('Combos')).toEqual(['/combos/combo0000001', '/combos/combo0000002'])
    expect(links('Gloves')).toEqual(['/gloves/sport/vice', '/gloves/specialist/crimson-kimono'])
    expect(links('Knives')).toEqual(['/knives/karambit/doppler-ruby'])
    expect(rows('Combos')[0]).toHaveTextContent('Sport Gloves | ViceKarambit | Doppler (Ruby)1,2345')
    expect(rows('Gloves')[0]).toHaveTextContent('ViceSport Gloves405')
    expect(rows('Combos')[0].querySelector('img')?.getAttribute('src')).toMatch(/640\.webp$/)
    expect(rows('Combos')[1].querySelector('img')).toBeNull()
    expect(rows('Gloves')[0].querySelector('img')).toHaveAttribute('src', copyOf('sport', 'vice'))

    await user.click(screen.getByRole('button', { name: 'By 3D views' }))
    expect(links('Combos')).toEqual(['/combos/combo0000002', '/combos/combo0000001'])
    expect(links('Gloves')).toEqual(['/gloves/specialist/crimson-kimono', '/gloves/sport/vice'])
  })

  it('gives every name in full on hover', async () => {
    open()
    await box('Combo views')
    for (const [where, name] of [
      ['Combos', 'Karambit | Doppler (Ruby)'],
      ['Combos', 'Specialist Gloves | Crimson Kimono'],
      ['Knives', 'Doppler (Ruby)'],
      ['Picked in the playground', 'Sport Gloves'],
      ['Maps picked', 'Dust II'],
      ['Agents picked', "'Blueberries' Buckshot"],
    ]) {
      for (const one of list(where).getAllByText(name)) {
        expect(one).toHaveClass('truncate')
        expect(one).toHaveAttribute('title', name)
      }
    }
  })

  it('lists what is picked in the 3D views', async () => {
    open()
    await box('Combo views')
    expect(rows('Picked in the playground').map((one) => one.textContent)).toEqual(['ViceSport Gloves7'])
    expect(rows('Maps picked').map((one) => one.textContent)).toEqual(['Dust II6', 'Vertigo4'])
    expect(rows('Agents picked').map((one) => one.textContent)).toEqual(["'Blueberries' BuckshotNSWC SEAL3"])
  })

  it('shows zeros and says so when nothing was counted', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.empty().state.last_collected_at = null
    const { user } = open(fake)
    expect(await screen.findByRole('button', { name: '0 Combo views' })).toBeInTheDocument()
    expect(screen.getByText('Nothing collected yet.')).toBeInTheDocument()
    expect(screen.getByText('Nothing counted yet.')).toBeInTheDocument()
    expect(screen.getAllByText('Nothing counted in this range.')).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(await screen.findByText('Nothing counted yet.')).toBeInTheDocument()
  })

  it('collects now', async () => {
    const fake = new FakeApi().withSession()
    fake.stats.waiting = 1000
    const { user } = open(fake)
    expect(await screen.findByText(`Last collected ${when('2026-12-24T10:05:00Z')}.`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Collect now' }))
    expect(await screen.findByText(`Last collected ${when('2026-12-24T11:30:00Z')}.`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '1,435 Combo views' })).toBeInTheDocument()
    expect(fake.to('POST /admin/stats/collect')).toHaveLength(1)
    expect(fake.to('POST /admin/submissions/collect')).toHaveLength(0)
  })

  it.each([
    ['unreachable', /inbox didn't answer/],
    ['refused', /refused the token/],
    ['bad_answer', /something unexpected/],
    ['not_saved', /couldn't be saved/],
    ['not_counting', /doesn't count yet/],
  ] as const)('says why collecting failed: %s', async (code, text) => {
    const fake = new FakeApi().withSession()
    fake.stats.state.last_error = code
    open(fake)
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(await box('Combo views')).toBeInTheDocument()
  })

  it('says when collecting is off, also when it is turned off meanwhile', async () => {
    const fake = new FakeApi().withSession()
    const { user } = open(fake)
    const collect = await screen.findByRole('button', { name: 'Collect now' })
    fake.stats.state.collecting = false
    await user.click(collect)
    expect(await screen.findByText(/Collecting is off/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Collect now' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says when Collect now or a range fails, and tries again', async () => {
    const fake = new FakeApi().withSession()
    const { user } = open(fake)
    fake.next('POST /admin/stats/collect', 'network-error')
    await user.click(await screen.findByRole('button', { name: 'Collect now' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the API')
    fake.next('GET /admin/stats', error(500, 'broken'))
    await user.click(screen.getByRole('button', { name: '90 days' }))
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(bars()).toHaveLength(90))
  })
})
