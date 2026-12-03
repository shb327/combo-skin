/** A pair's fields for the viewer, from `viewer-items.json` (written from the catalog snapshot
 * by the API's `export-website`), with the float and seed the visitor chose for each item.
 * Imported only by the playground's window, so the indexes load with it and not with the home
 * page. */
import items from '@/data/viewer-items.json'
import type { Kind } from '@/api/client'
import type { Pair, Pick } from './pair'
import type { ViewerCombo } from './params'
import { clampFloat, type Range } from './wear'

type Finish = [paint: number, floatMin: number | null, floatMax: number | null]
type Types = Record<string, { def_index: number; finishes: Record<string, Finish> }>

const GLOVES = items.gloves as unknown as Types
const KNIVES = items.knives as unknown as Types

/** An item's float and seed; a Vanilla knife has no float, and its seed is never sent. */
export interface Look {
  float: number | null
  seed: number
}

export type Looks = Record<keyof Pair, Look>

const typesOf = (kind: Kind) => (kind === 'gloves' ? GLOVES : KNIVES)

function finishOf(kind: Kind, pick: Pick) {
  const type = typesOf(kind)[pick.type]
  const finish = type?.finishes[pick.finish]
  return type && finish ? { index: type.def_index, finish } : null
}

/** A finish's float range; null for Vanilla, which has none. */
export function rangeOf(kind: Kind, pick: Pick): Range | null {
  const [, min, max] = finishOf(kind, pick)?.finish ?? []
  return min === undefined || min === null || max === undefined || max === null ? null : [min, max]
}

/** Where every item starts, and where "Reset" goes: the lowest float, seed 0. */
export function startLook(kind: Kind, pick: Pick): Look {
  return { float: rangeOf(kind, pick)?.[0] ?? null, seed: 0 }
}

export const startLooks = (pair: Pair): Looks => ({
  gloves: startLook('gloves', pair.gloves),
  knife: startLook('knives', pair.knife),
})

/** The look of an item swapped to another finish: its float carried over, inside the new range
 * (from Vanilla, the new lowest), and seed 0. */
export function swappedLook(kind: Kind, look: Look, pick: Pick): Look {
  const range = rangeOf(kind, pick)
  if (!range) return { float: null, seed: 0 }
  return { float: look.float === null ? range[0] : clampFloat(look.float, range), seed: 0 }
}

/** An item's index, paint index, float and seed. Vanilla (no float range) is paint 0 with neither;
 * a seed of 0 is left out, as the viewer draws it anyway and a card sends none. */
function drawn(kind: Kind, pick: Pick, look: Look) {
  const found = finishOf(kind, pick)
  if (!found) return null
  const [paint, floatMin] = found.finish
  const vanilla = floatMin === null
  return {
    index: String(found.index),
    paint: String(vanilla ? 0 : paint),
    float: vanilla || look.float === null ? undefined : String(look.float),
    seed: vanilla || look.seed === 0 ? undefined : String(look.seed),
  }
}

/** The viewer's fields for a pair, at each item's look (by default, its start), or null for slugs
 * the items lack. */
export function pairViewerCombo(pair: Pair, looks: Looks = startLooks(pair)): ViewerCombo | null {
  const knife = drawn('knives', pair.knife, looks.knife)
  const gloves = drawn('gloves', pair.gloves, looks.gloves)
  if (!knife || !gloves) return null
  return {
    knife: knife.index,
    knife_paint: knife.paint,
    knife_float: knife.float,
    knife_seed: knife.seed,
    gloves: gloves.index,
    gloves_paint: gloves.paint,
    gloves_float: gloves.float,
    gloves_seed: gloves.seed,
  }
}
