/** Every page's title: one function, used by the app for `document.title` and by the prerender for
 * each page's `<title>` and `og:title` (spec 022, R4), so a title is the same however the page
 * was reached. */
import type { Kind } from '@/api/client'
import { comboWord } from '@/components/comboText'

export const SITE_NAME = 'Combo Skin'
export const HOME_TITLE = `${SITE_NAME}: CS2 knife and glove combos`

export type Page =
  | { page: 'home' }
  | { page: 'kind'; kind: Kind }
  | { page: 'type'; name: string }
  /** `name` is "Specialist Gloves | Mogul"; `count` is left out until the combos have loaded. */
  | { page: 'combos'; kind: Kind; name: string; count?: number }
  | { page: 'document'; title: string }
  | { page: 'not-found' }

/** What a finish's combos are paired with: a glove finish's combos are knives. */
export function pairedWith(kind: Kind): 'knife' | 'glove' {
  return kind === 'gloves' ? 'knife' : 'glove'
}

export function kindName(kind: Kind): 'Gloves' | 'Knives' {
  return kind === 'gloves' ? 'Gloves' : 'Knives'
}

/** "Specialist Gloves | Mogul: 3 knife combos – Combo Skin", "Gloves – Combo Skin", ... */
export function pageTitle(page: Page): string {
  switch (page.page) {
    case 'home':
      return HOME_TITLE
    case 'kind':
      return `${kindName(page.kind)} – ${SITE_NAME}`
    case 'type':
      return `${page.name} finishes – ${SITE_NAME}`
    case 'combos':
      return page.count === undefined
        ? `${page.name} – ${SITE_NAME}`
        : `${page.name}: ${page.count} ${pairedWith(page.kind)} ${comboWord(page.count)} – ${SITE_NAME}`
    case 'document':
      return `${page.title} – ${SITE_NAME}`
    case 'not-found':
      return `Page not found – ${SITE_NAME}`
  }
}
