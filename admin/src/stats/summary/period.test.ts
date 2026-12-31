import { describe, expect, it } from 'vitest'
import { addDays, lengthOf, periodName, problemOf } from './period'

it.each([
  ['2027-01-01', '2027-01-30', '1 to 30 January 2027'],
  ['2027-01-23', '2027-02-21', '23 January to 21 February 2027'],
  ['2026-12-10', '2027-01-08', '10 December 2026 to 8 January 2027'],
  ['2027-01-05', '2027-01-05', '5 January 2027'],
])('names the days from %s to %s', (first, last, name) => {
  expect(periodName({ first, last })).toBe(name)
})

it('counts both ends, over a change of the clocks too', () => {
  expect(lengthOf({ first: '2027-03-01', last: '2027-03-31' })).toBe(31)
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
})

describe('the periods that can be made', () => {
  const yesterday = '2027-02-21'
  it.each([
    ['2027-02-21', '2027-02-21', null],
    ['2026-02-21', '2027-02-21', null],
    ['', '2027-02-21', 'Pick both days.'],
    ['2027-02-30', '2027-02-21', 'Pick both days.'],
    ['soon', '2027-02-21', 'Pick both days.'],
    ['2027-02-02', '2027-02-01', 'The first day is after the last.'],
    ['2027-02-02', '2027-02-22', 'The last day can be yesterday at the latest.'],
    ['2026-02-20', '2027-02-21', 'A report can have at most 366 days.'],
  ])('%s to %s: %s', (first, last, problem) => {
    expect(problemOf({ first, last }, yesterday)).toBe(problem)
  })
})
