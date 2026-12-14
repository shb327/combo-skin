import type { Pair, SuggestedFinish } from './queries'

/** The pair by its slugs: what stays the same while its messages come and go. */
export const keyOf = ({ gloves, knife }: Pair) =>
  [gloves, knife].map((one) => `${one.type_slug}/${one.finish_slug}`).join(' ')

/** A pair is new while any of its messages is, and those come first. */
export const isNew = (pair: Pair) => pair.messages[0]?.resolved_at === null

/** "Sport Gloves | Vice", or the slugs as they were sent while the catalog doesn't know them. */
export const nameOf = ({ item, type_slug, finish_slug }: SuggestedFinish) =>
  item ? `${item.type_name} | ${item.display_name}` : `${type_slug} / ${finish_slug}`
