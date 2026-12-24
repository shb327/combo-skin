import { describe, expect, it } from 'vitest'
import type { StatsDay } from './queries'
import { barsOf, scaleOf } from './bars'
import { mapName } from './names'

const day = (i: number, more: Partial<StatsDay> = {}): StatsDay => ({
  day: new Date(Date.UTC(2026, 7, 1 + i)).toISOString().slice(0, 10),
  full: false,
  unfinished: false,
  item_views: 0,
  combo_views: 1,
  views_3d: 0,
  playground_opens: 0,
  searches: 0,
  ...more,
})
const days = (n: number, last: Partial<StatsDay> = { unfinished: true }) =>
  Array.from({ length: n }, (_, i) => day(i, i === n - 1 ? last : {}))

describe('the bars', () => {
  it('are days up to 120 days, and weeks after that', () => {
    expect(barsOf(days(120), 'combo_views')).toHaveLength(120)
    const weeks = barsOf(days(121), 'combo_views')
    expect(weeks).toHaveLength(18)
    expect(weeks[0]).toMatchObject({ value: 7, label: 'Week of 1 Aug', unfinished: false })
    expect(weeks.at(-1)).toMatchObject({ value: 2, label: 'Week of 28 Nov, so far', unfinished: true })
  })

  it('name the year once there is more than one', () => {
    expect(barsOf(days(400), 'combo_views')[0].label).toBe('Week of 1 Aug 2026')
  })

  it('say which days are unfinished or full, also inside a week', () => {
    const [first, second] = barsOf([day(0, { full: true }), day(1, { unfinished: true })], 'combo_views')
    expect(first).toMatchObject({ full: true, unfinished: false, label: '1 Aug, limit reached' })
    expect(second).toMatchObject({ full: false, unfinished: true, label: '2 Aug, so far' })
    const many = days(121)
    many[3] = day(3, { full: true })
    expect(barsOf(many, 'combo_views')[0]).toMatchObject({ full: true, label: 'Week of 1 Aug, limit reached' })
  })
})

describe('the scale', () => {
  it.each([
    [0, [0, 1]],
    [1, [0, 1]],
    [3, [0, 1, 2, 3]],
    [7, [0, 2, 4, 6, 8]],
    [2122, [0, 500, 1000, 1500, 2000, 2500]],
  ])('has whole steps over %i', (max, ticks) => {
    expect(scaleOf(max)).toEqual(ticks)
  })
})

it('names maps', () => {
  expect(['de_dust2', 'de_vertigo', 'cs_office', 'ar_pool_day', 'studio'].map(mapName)).toEqual([
    'Dust II',
    'Vertigo',
    'Office',
    'Pool Day',
    'Studio',
  ])
})
