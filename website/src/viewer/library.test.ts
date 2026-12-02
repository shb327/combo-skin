import { describe, expect, it } from 'vitest'
import { createApi } from '@/api/client'
import { createQueryClient } from '@/api/queries'
import { COUNTS_PATH, ORIGIN, combo, fakeApi, item } from '@/test/fakeApi'
import { findInLibrary } from './library'
import { START } from './pair'

const HEDGE_MAZE = item({ type_slug: 'sport', finish_slug: 'hedge-maze', type_name: 'Sport Gloves', display_name: 'Hedge Maze' })
const VANILLA = item({ type_slug: 'karambit', finish_slug: 'vanilla', float_min: null, float_max: null })
const OTHER = item({ type_slug: 'butterfly', finish_slug: 'vanilla', float_min: null, float_max: null })
const TOP = combo('7ri1g73as5km', 10, HEDGE_MAZE, VANILLA)

function setup(counts: { gloves?: number; knives?: number }) {
  const api = fakeApi()
  api.counts({
    gloves: counts.gloves ? { sport: { 'hedge-maze': counts.gloves } } : {},
    knives: counts.knives ? { karambit: { vanilla: counts.knives } } : {},
  })
  const client = createApi({ baseUrl: ORIGIN, fetch: api.fetch })
  const queryClient = createQueryClient({ retryDelay: 0 })
  const paths = () => api.requests.map((request) => new URL(request.url).pathname)
  return { api, client, queryClient, paths }
}

describe('finding a pair in the library', () => {
  it('reads no finish file when either finish has no combos', async () => {
    for (const counts of [{ gloves: 3 }, { knives: 3 }, {}]) {
      const { client, queryClient, paths } = setup(counts)
      expect(await findInLibrary(queryClient, client, START)).toBeNull()
      expect(paths()).toEqual([COUNTS_PATH])
    }
  })

  it('reads the file of the finish with fewer combos, once, and finds the pair', async () => {
    const { api, client, queryClient, paths } = setup({ gloves: 19, knives: 2 })
    api.combos('/knives/karambit/vanilla/combos', [combo('x00000000001', 8, item({ type_slug: 'sport', finish_slug: 'nocts' }), VANILLA), TOP])
    const found = await findInLibrary(queryClient, client, START)
    expect(found?.combo.id).toBe('7ri1g73as5km')
    expect(found?.href).toBe('/knives/karambit/vanilla/combos#7ri1g73as5km')
    expect(await findInLibrary(queryClient, client, START)).toEqual(found)
    expect(paths()).toEqual([COUNTS_PATH, '/data/knives/karambit/vanilla.json'])
  })

  it('reads the gloves’ file on a tie', async () => {
    const { api, client, queryClient, paths } = setup({ gloves: 2, knives: 2 })
    api.combos('/gloves/sport/hedge-maze/combos', [TOP])
    expect((await findInLibrary(queryClient, client, START))?.href).toBe('/gloves/sport/hedge-maze/combos#7ri1g73as5km')
    expect(paths()).toEqual([COUNTS_PATH, '/data/gloves/sport/hedge-maze.json'])
  })

  it('is null when the file holds no combo of the pair', async () => {
    const { api, client, queryClient } = setup({ gloves: 1, knives: 1 })
    api.combos('/gloves/sport/hedge-maze/combos', [combo('x00000000001', 8, HEDGE_MAZE, OTHER)])
    expect(await findInLibrary(queryClient, client, START)).toBeNull()
  })

  it('is null when the counts or the file cannot be loaded', async () => {
    const counts = setup({ gloves: 1, knives: 1 })
    counts.api.reply('network-error', 'network-error')
    expect(await findInLibrary(counts.queryClient, counts.client, START)).toBeNull()
    const file = setup({ gloves: 1, knives: 1 })
    expect(await findInLibrary(file.queryClient, file.client, START)).toBeNull()
  })
})
