/** Search by name, shared by the app bar's search and the playground's pickers: every word of
 * the query must be in the name ("Karambit | Doppler (Ruby)"), or one of its aliases must. */
export const ALIASES: Record<string, string[]> = {
  'bfk': ['butterfly'],
  'kara': ['karambit'],
  'bayo': ['bayonet'],
  'daggers': ['shadow daggers'],
  'sd': ['shadow daggers'],
  'bt': ['butterfly'],
  'hw': ['hand wraps'],
  'bf': ['broken fang'],
  'ch': ['case hardened'],
  'cw': ['crimson web'],
  'mf': ['marble fade'],
  'tt': ['tiger tooth'],
  'bp': ['black pearl'],
  'p1': ['phase 1'],
  'p2': ['phase 2'],
  'p3': ['phase 3'],
  'p4': ['phase 4'],
}

/** A test of names against a query; an empty query matches every name. */
export function matcher(query: string): (name: string) => boolean {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const aliases = ALIASES[word]
      return aliases ? [word, ...aliases] : [word]
    })
  return (name) => {
    const lower = name.toLowerCase()
    return words.every((options) => options.some((word) => lower.includes(word)))
  }
}
