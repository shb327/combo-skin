/** The combo playground's pair: any glove finish with any knife finish, by their catalog slugs.
 * Small and free of the viewer's data, so the home page can name the starting pair. */
import { gloveTypes } from '@/data/gloves'
import { knifeTypes } from '@/data/knives'
import type { Kind } from '@/api/client'

export interface Pick {
  type: string
  finish: string
}

export interface Pair {
  gloves: Pick
  knife: Pick
}

/** The playground window's id in the visit's 3D state; its address is `?3d=1`. */
export const PLAYGROUND = 'playground'

/** Where the playground always starts: the library's top-rated combo when it was built. */
export const START: Pair = {
  gloves: { type: 'sport', finish: 'hedge-maze' },
  knife: { type: 'karambit', finish: 'vanilla' },
}

/** The catalog's types of a kind. */
export const typesOf = (kind: Kind) => (kind === 'gloves' ? gloveTypes : knifeTypes)

export const kindOf = (side: keyof Pair): Kind => (side === 'gloves' ? 'gloves' : 'knives')

/** The catalog's type and finish of a pick, or null for slugs it does not list. */
export function lookUp(kind: Kind, pick: Pick) {
  const type = typesOf(kind).find((one) => one.id === pick.type)
  const finish = type?.finishes.find((one) => one.id === pick.finish)
  return type && finish ? { type, finish } : null
}

/** "Sport Gloves | Hedge Maze". */
export function pickName(kind: Kind, pick: Pick): string {
  const found = lookUp(kind, pick)
  return found ? `${found.type.name} | ${found.finish.name}` : `${pick.type} | ${pick.finish}`
}

export const pairName = (pair: Pair) => `${pickName('gloves', pair.gloves)} with ${pickName('knives', pair.knife)}`

/** The pair's key in the visit's 3D state, for the pairs the viewer cannot draw. */
export const pairKey = (pair: Pair) =>
  `pair:${pair.gloves.type}.${pair.gloves.finish}+${pair.knife.type}.${pair.knife.finish}`

export const samePick = (a: Pick, b: Pick) => a.type === b.type && a.finish === b.finish
