const DAY = 86_400_000

export interface Period {
  first: string
  last: string
}

export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10)
export const lengthOf = ({ first, last }: Period) => (Date.parse(last) - Date.parse(first)) / DAY + 1

export function dateName(day: string, parts: 'day' | 'month' | 'year' = 'year') {
  return new Date(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    ...(parts !== 'day' && { month: 'long' }),
    ...(parts === 'year' && { year: 'numeric' }),
  })
}

/** "1 to 30 January 2027", naming the first day's month and year only where they differ. */
export function periodName({ first, last }: Period): string {
  if (first === last) return dateName(first)
  const parts = first.slice(0, 7) === last.slice(0, 7) ? 'day' : first.slice(0, 4) === last.slice(0, 4) ? 'month' : 'year'
  return `${dateName(first, parts)} to ${dateName(last)}`
}

/** The longest period, as the API takes it. */
const LONGEST = 366

/** The last whole day (UTC), where a report ends at the latest. */
export const yesterday = () => addDays(new Date().toISOString().slice(0, 10), -1)

/** A date that exists, as the API writes it. */
const isDay = (day: string) =>
  /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) && addDays(day, 0) === day

/** Why a report can't have this period, or null. `latest` is the last day it can end on. */
export function problemOf(period: Period, latest: string): string | null {
  if (!isDay(period.first) || !isDay(period.last)) return 'Pick both days.'
  if (period.first > period.last) return 'The first day is after the last.'
  if (period.last > latest) return 'The last day can be yesterday at the latest.'
  if (lengthOf(period) > LONGEST) return `A report can have at most ${LONGEST} days.`
  return null
}

/** As many days just before. */
export const periodBefore = (period: Period): Period => ({
  first: addDays(period.first, -lengthOf(period)),
  last: addDays(period.first, -1),
})
