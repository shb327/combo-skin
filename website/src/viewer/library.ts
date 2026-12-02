/** Whether the playground's pair is a combo in the library, from the published data files only:
 * the counts first, then the data file of the finish with fewer combos (the gloves' on a tie),
 * through the same cached queries as the combos pages. A pair is at most one combo (the API
 * allows one per glove and knife finish), and it is in both finishes' files. */
import type { QueryClient } from '@tanstack/react-query'
import type { Api, Kind, PublicCombo } from '@/api/client'
import { finishCount } from '@/api/counts'
import { comboCountsQuery, finishCombosQuery } from '@/api/queries'
import type { Pair } from './pair'

export interface InLibrary {
  combo: PublicCombo
  /** Its card: the combos page of the finish whose file was read. */
  href: string
}

/** The pair's combo, or null when it is not one, or when the data could not be loaded. */
export async function findInLibrary(queryClient: QueryClient, api: Api, pair: Pair): Promise<InLibrary | null> {
  try {
    const counts = await queryClient.fetchQuery(comboCountsQuery(api))
    const gloves = finishCount(counts, 'gloves', pair.gloves.type, pair.gloves.finish)
    const knives = finishCount(counts, 'knives', pair.knife.type, pair.knife.finish)
    if (gloves === 0 || knives === 0) return null
    const kind: Kind = knives < gloves ? 'knives' : 'gloves'
    const own = kind === 'gloves' ? pair.gloves : pair.knife
    const other = kind === 'gloves' ? pair.knife : pair.gloves
    const combos = await queryClient.fetchQuery(finishCombosQuery(api, queryClient, kind, own.type, own.finish))
    const combo = combos.find((one) => {
      const item = kind === 'gloves' ? one.knife : one.glove
      return item.type_slug === other.type && item.finish_slug === other.finish
    })
    return combo ? { combo, href: `/${kind}/${own.type}/${own.finish}/combos#${combo.id}` } : null
  } catch {
    return null
  }
}
