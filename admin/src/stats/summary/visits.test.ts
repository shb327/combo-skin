import { expect, it } from 'vitest'
import { visitsOf, type Boxes } from './visits'

const EMPTY: Boxes = { total: '', countries: '', devices: '', sources: '' }
const read = (boxes: Partial<Boxes>) => visitsOf({ ...EMPTY, ...boxes })

it('leaves the visits out when every box is empty', () => {
  expect(read({ countries: ' \n ' })).toEqual({ visits: null, problems: {} })
})

it('reads one name and number to a line', () => {
  const { visits, problems } = read({
    total: ' 2,914 ',
    countries: 'Germany 412\n\n  United States\t1,386  \n',
    devices: 'Desktop 1.8k',
    sources: 'None (direct) 58',
  })
  expect(problems).toEqual({})
  expect(visits).toEqual({
    total: 2914,
    countries: [
      { name: 'Germany', visits: 412 },
      { name: 'United States', visits: 1386 },
    ],
    devices: [{ name: 'Desktop', visits: 1800 }],
    sources: [{ name: 'None (direct)', visits: 58 }],
  })
  expect(read({ total: '1.25M' }).visits?.total).toBe(1250000)
})

it.each([
  [{ total: 'many' }, { total: 'Write a number, such as 2914.' }],
  [{ total: '0' }, { total: 'Write a number, such as 2914.' }],
  [{ total: '1.914' }, { total: 'Write a number, such as 2914.' }],
  [{ countries: 'Germany 412' }, { total: 'Add all visits, for the percentages.' }],
  [{ total: '900', countries: 'Germany 412\nPoland' }, { countries: 'Can’t read “Poland”.' }],
  [{ total: '900', sources: '412' }, { sources: 'Can’t read “412”.' }],
  [{ total: '900', devices: 'Desktop 700\nMobile 300' }, { devices: 'These are more than all visits.' }],
])('refuses %o', (boxes, problems) => {
  expect(read(boxes)).toEqual({ visits: null, problems })
})

it('gives rounded numbers some room', () => {
  expect(read({ total: '2.9k', devices: 'Desktop 1807\nMobile 1107' }).problems).toEqual({})
})
