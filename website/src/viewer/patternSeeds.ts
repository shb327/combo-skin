/** The community's named patterns for a knife (spec 020's pattern groups): each group's name and
 * its example seed for that knife, written by the API's `python -m combo_api.patterns
 * export-website`. Imported only by the playground's window. */
import seeds from '@/data/pattern-seeds.json'
import type { Pick } from './pair'

const KNIVES = seeds.knives as unknown as Record<string, Record<string, [name: string, seed: number][]>>

/** A knife finish's named patterns for its type, in the groups file's order. */
export function namedSeeds(knife: Pick): { name: string; seed: number }[] {
  return (KNIVES[knife.finish]?.[knife.type] ?? []).map(([name, seed]) => ({ name, seed }))
}
