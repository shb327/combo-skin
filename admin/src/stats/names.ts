/** A map's name from its id: `de_vertigo` is Vertigo. The viewer has the names, but the counts
 * only have ids. */
export function mapName(id: string): string {
  if (id === 'de_dust2') return 'Dust II'
  return id
    .replace(/^(de|cs|ar)_/, '')
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}
