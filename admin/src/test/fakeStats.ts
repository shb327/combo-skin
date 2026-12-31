/** The fake API's usage counts: every day of a range with the same numbers but for combo views,
 * which grow by one a day, and the lists. */
import type { components } from '../api/schema'
import { copyOf, picture, screenshotOf, type Answer, type Kind } from './fakeCatalog'

type Stats = components['schemas']['Stats']
type Summary = components['schemas']['StatsSummary']
type Finish = components['schemas']['PopularFinish']

export const LAST_DAY = '2026-12-24'
const DAY = 86_400_000

function finish(kind: Kind, type: string, slug: string, type_name: string, display_name: string): Omit<Finish, 'views' | 'views_3d'> {
  return {
    kind,
    type_slug: type,
    finish_slug: slug,
    type_name,
    display_name,
    image_url: copyOf(type, slug),
    fallback_image_url: picture(type, slug),
  }
}
export const VICE = finish('glove', 'sport', 'vice', 'Sport Gloves', 'Vice')
export const KIMONO = finish('glove', 'specialist', 'crimson-kimono', 'Specialist Gloves', 'Crimson Kimono')
export const RUBY = finish('knife', 'karambit', 'doppler-ruby', 'Karambit', 'Doppler (Ruby)')

export class StatsStore {
  /** Days counted before and on the last one; "all" shows them all. */
  counted = 40
  /** Changes to single days, by date. */
  days: Record<string, Partial<Stats['days'][number]>> = {}
  /** Combo views that "Collect now" adds to the last day. */
  waiting = 0
  state: Pick<Stats, 'collecting' | 'last_collected_at' | 'last_error'> = {
    collecting: true,
    last_collected_at: '2026-12-24T10:05:00Z',
    last_error: null,
  }
  countedFrom: string | null = '2026-11-15'
  /** What a report has beside its period, days and lists. */
  report: Pick<Summary, 'totals' | 'before' | 'library'> = {
    totals: { item_views: 1500, combo_views: 12345, views_3d: 80, playground_opens: 40, searches: 7 },
    before: { item_views: 1000, combo_views: 24690, views_3d: 80, playground_opens: 0, searches: 0 },
    library: { combos: 4340, gloves: 94, knives: 576 },
  }
  lists: Pick<Stats, 'combos' | 'gloves' | 'knives' | 'playground' | 'maps' | 'agents'> = {
    combos: {
      by_views: [
        { id: 'combo0000001', glove: VICE, knife: RUBY, screenshot: screenshotOf('combo0000001'), views: 1234, views_3d: 5 },
        { id: 'combo0000002', glove: KIMONO, knife: RUBY, screenshot: null, views: 30, views_3d: 9 },
      ],
      by_3d_views: [
        { id: 'combo0000002', glove: KIMONO, knife: RUBY, screenshot: null, views: 30, views_3d: 9 },
        { id: 'combo0000001', glove: VICE, knife: RUBY, screenshot: screenshotOf('combo0000001'), views: 1234, views_3d: 5 },
      ],
    },
    gloves: {
      by_views: [{ ...VICE, views: 40, views_3d: 5 }, { ...KIMONO, views: 20, views_3d: 9 }],
      by_3d_views: [{ ...KIMONO, views: 20, views_3d: 9 }, { ...VICE, views: 40, views_3d: 5 }],
    },
    knives: {
      by_views: [{ ...RUBY, views: 60, views_3d: 14 }],
      by_3d_views: [{ ...RUBY, views: 60, views_3d: 14 }],
    },
    playground: [{ ...VICE, picks: 7 }],
    maps: [{ id: 'de_dust2', picks: 6 }, { id: 'de_vertigo', picks: 4 }],
    agents: [{ def_index: 4619, name: "'Blueberries' Buckshot | NSWC SEAL", picks: 3 }],
  }

  /** Nothing was ever counted. */
  empty() {
    this.counted = 0
    this.countedFrom = null
    const none = { by_views: [], by_3d_views: [] }
    this.lists = { combos: none, gloves: none, knives: none, playground: [], maps: [], agents: [] }
    return this
  }

  read(query: URLSearchParams): Answer {
    const range = query.get('range') ?? '30'
    const length = range === 'all' ? this.counted : Number(range)
    const last = Date.parse(LAST_DAY)
    const days = Array.from({ length }, (_, i) => {
      const day = new Date(last - (length - 1 - i) * DAY).toISOString().slice(0, 10)
      const counted = length - i <= this.counted
      return {
        day,
        full: false,
        unfinished: day === LAST_DAY,
        item_views: counted ? 2 : 0,
        combo_views: counted ? i + 1 : 0,
        views_3d: 0,
        playground_opens: counted ? 1 : 0,
        searches: counted ? 3 : 0,
        ...this.days[day],
      }
    })
    const sum = (key: 'item_views' | 'combo_views' | 'views_3d' | 'playground_opens' | 'searches') =>
      days.reduce((total, day) => total + day[key], 0)
    const totals = {
      item_views: sum('item_views'),
      combo_views: sum('combo_views'),
      views_3d: sum('views_3d'),
      playground_opens: sum('playground_opens'),
      searches: sum('searches'),
    }
    return [200, { totals, days, ...this.lists, ...this.state, counted_from: this.countedFrom } satisfies Stats]
  }

  /** Every day has ten combo views, from the first one counted. */
  summary(query: URLSearchParams): Answer {
    const [first, last] = [query.get('first')!, query.get('last')!]
    const length = (Date.parse(last) - Date.parse(first)) / DAY + 1
    const days = Array.from({ length }, (_, i) => {
      const day = new Date(Date.parse(first) + i * DAY).toISOString().slice(0, 10)
      return {
        day,
        full: false,
        unfinished: false,
        item_views: 0,
        combo_views: this.countedFrom && day >= this.countedFrom ? 10 : 0,
        views_3d: 0,
        playground_opens: 0,
        searches: 0,
        ...this.days[day],
      }
    })
    const { combos, gloves, knives } = this.lists
    const body = { first, last, made_on: LAST_DAY, counted_from: this.countedFrom, days, combos, gloves, knives }
    return [200, { ...body, ...this.report } satisfies Summary]
  }

  collect(): Answer {
    if (!this.state.collecting) return [409, { detail: 'collecting_off' }]
    if (this.state.last_error === null) {
      if (this.waiting) this.days[LAST_DAY] = { combo_views: this.waiting }
      this.state.last_collected_at = '2026-12-24T11:30:00Z'
    }
    return [204]
  }
}
