import type { Measure, StatsDay } from './queries'

/** Longer ranges are shown by week. */
const MOST_DAYS = 120

export interface Bar {
  /** Its first day, short, for the axis. */
  date: string
  label: string
  value: number
  /** Some of it is still being counted. */
  unfinished: boolean
  /** Counting stopped early, at the inbox's limit. */
  full: boolean
}

export const isWeekly = (days: StatsDay[]) => days.length > MOST_DAYS

function dateOf(day: string, withYear = false) {
  const year = withYear ? ({ year: 'numeric' } as const) : {}
  return new Date(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC', ...year })
}

export function barsOf(days: StatsDay[], measure: Measure): Bar[] {
  const size = isWeekly(days) ? 7 : 1
  const bars: Bar[] = []
  for (let i = 0; i < days.length; i += size) {
    const some = days.slice(i, i + size)
    const full = some.some((day) => day.full)
    const unfinished = some.some((day) => day.unfinished)
    const first = dateOf(some[0].day, days.length > 365)
    bars.push({
      date: dateOf(some[0].day),
      label: `${size > 1 ? 'Week of ' : ''}${first}${full ? ', limit reached' : ''}${unfinished ? ', so far' : ''}`,
      value: some.reduce((sum, day) => sum + day[measure], 0),
      unfinished,
      full,
    })
  }
  return bars
}

/** The axis: whole, round steps from 0 to at least `max`, about five. */
export function scaleOf(max: number): number[] {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, max)))
  const step = [0.2, 0.5, 1, 2].map((part) => part * power).find((one) => one >= 1 && max / one <= 5) ?? power
  const count = Math.max(1, Math.ceil(max / step))
  return Array.from({ length: count + 1 }, (_, i) => i * step)
}
