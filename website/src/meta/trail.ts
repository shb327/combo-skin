/** The levels of a browse page, from Home down to the page itself. The prerender's breadcrumbs and
 * the page's own way back both come from here, so their names and links are the same. */
import type { Kind } from '@/api/client'
import { kindName } from './titles'

export interface Level {
  name: string
  path: string
}

interface Named {
  id: string
  name: string
}

export function trailOf(kind: Kind, type?: Named, finish?: Named): Level[] {
  const trail = [
    { name: 'Home', path: '/' },
    { name: kindName(kind), path: `/${kind}` },
  ]
  if (type) {
    trail.push({ name: type.name, path: `/${kind}/${type.id}` })
    if (finish) trail.push({ name: finish.name, path: `/${kind}/${type.id}/${finish.id}/combos` })
  }
  return trail
}

/** The level above the page a trail leads to. */
export function levelAbove(trail: Level[]): Level {
  return trail[trail.length - 2]
}

/** The way back's accessible name. */
export function backLabel(level: Level): string {
  return `Back to ${level.name}`
}
