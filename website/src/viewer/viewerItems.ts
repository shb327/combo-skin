/** A pair's fields for the viewer, from `viewer-items.json` (written from the catalog snapshot
 * by the API's `export-website`). Imported only by the playground's window, so the indexes load
 * with it and not with the home page. */
import items from '@/data/viewer-items.json'
import type { Pair, Pick } from './pair'
import type { ViewerCombo } from './params'

type Finish = [paint: number, floatMin: number | null, floatMax: number | null]
type Types = Record<string, { def_index: number; finishes: Record<string, Finish> }>

const GLOVES = items.gloves as unknown as Types
const KNIVES = items.knives as unknown as Types

/** An item's index, paint index and lowest float; no seed, so the viewer draws seed 0. Vanilla
 * (no float range) is paint 0 with no float. */
function drawn(types: Types, pick: Pick) {
  const type = types[pick.type]
  const finish = type?.finishes[pick.finish]
  if (!type || !finish) return null
  const [paint, floatMin] = finish
  return {
    index: String(type.def_index),
    paint: String(floatMin === null ? 0 : paint),
    float: floatMin === null ? undefined : String(floatMin),
  }
}

/** The viewer's fields for a pair outside the library, or null for slugs the items lack. */
export function pairViewerCombo(pair: Pair): ViewerCombo | null {
  const knife = drawn(KNIVES, pair.knife)
  const gloves = drawn(GLOVES, pair.gloves)
  if (!knife || !gloves) return null
  return {
    knife: knife.index,
    knife_paint: knife.paint,
    knife_float: knife.float,
    knife_seed: undefined,
    gloves: gloves.index,
    gloves_paint: gloves.paint,
    gloves_float: gloves.float,
    gloves_seed: undefined,
  }
}
