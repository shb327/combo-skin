import { describe, expect, it } from 'vitest'
import catalog from '@/data/catalog.json'
import items from '@/data/viewer-items.json'
import seeds from '@/data/pattern-seeds.json'
import { fieldsLoad, fieldsUrl, viewerCombo, viewerLoad, viewerUrl } from './params'
import { START, pairKey, pairName } from './pair'
import { pairViewerCombo } from './viewerItems'
import { A } from '@/test/window'

const ORIGIN = 'https://viewer.example.com'

describe('the viewer items', () => {
  it('list exactly the types and finishes of the catalog, in its order', () => {
    for (const kind of ['gloves', 'knives'] as const) {
      const listed = items[kind] as Record<string, { def_index: number; finishes: Record<string, unknown> }>
      expect(Object.keys(listed)).toEqual(catalog[kind].map((type) => type.id))
      for (const type of catalog[kind]) {
        expect(Object.keys(listed[type.id].finishes)).toEqual(type.finishes.map((finish) => finish.id))
      }
    }
  })

  it('have every knife finish and type the named seeds list', () => {
    const knives = items.knives as Record<string, { finishes: Record<string, unknown> }>
    for (const [finish, types] of Object.entries(seeds.knives)) {
      for (const type of Object.keys(types)) {
        expect(knives[type]?.finishes[finish], `${type} | ${finish}`).toBeDefined()
      }
    }
  })
})

describe('a pair', () => {
  it('starts as Sport Gloves | Hedge Maze with Karambit | Vanilla', () => {
    expect(START).toEqual({ gloves: { type: 'sport', finish: 'hedge-maze' }, knife: { type: 'karambit', finish: 'vanilla' } })
    expect(pairName(START)).toBe('Sport Gloves | Hedge Maze with Karambit | Vanilla')
    expect(pairKey(START)).toBe('pair:sport.hedge-maze+karambit.vanilla')
  })

  it('is drawn with each finish’s lowest float and no seed', () => {
    const pair = { gloves: { type: 'specialist', finish: 'crimson-kimono' }, knife: { type: 'karambit', finish: 'doppler-ruby' } }
    expect(pairViewerCombo(pair)).toEqual({
      knife: '507',
      knife_paint: '415',
      knife_float: '0',
      knife_seed: undefined,
      gloves: '5034',
      gloves_paint: '10033',
      gloves_float: '0.06',
      gloves_seed: undefined,
    })
  })

  it('draws a vanilla knife with paint 0 and neither float nor seed', () => {
    const fields = pairViewerCombo(START)!
    expect(fields).toMatchObject({ knife: '507', knife_paint: '0', gloves_float: '0.06' })
    expect(fields.knife_float).toBeUndefined()
    expect(fields.knife_seed).toBeUndefined()
  })

  it('is null for a type or finish the items do not list', () => {
    expect(pairViewerCombo({ ...START, knife: { type: 'karambit', finish: 'nope' } })).toBeNull()
    expect(pairViewerCombo({ ...START, gloves: { type: 'nope', finish: 'hedge-maze' } })).toBeNull()
  })
})

describe('the address from fields', () => {
  it('is the address a combo gives, from its fields', () => {
    const choice = { agent: 4613, map: 'de_vertigo' }
    expect(fieldsUrl(ORIGIN, viewerCombo(A), choice)).toBe(viewerUrl(ORIGIN, A, choice))
    expect(fieldsUrl(ORIGIN, viewerCombo(A))).toBe(viewerUrl(ORIGIN, A))
    expect(fieldsLoad(viewerCombo(A), choice)).toEqual(viewerLoad(A, choice))
  })
})
