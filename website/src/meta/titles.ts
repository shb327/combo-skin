/** Every page's title: one function, used by the app for `document.title` and by the prerender for
 * each page's `<title>` and `og:title` (spec 022, R4), so a title is the same however the page
 * was reached. Titles name the item as people search it, with "CS2", and keep those words in the
 * first 60 characters or so; the site's name comes last (spec 022, Implementation notes, 9). */
import type { Kind } from '@/api/client'
import { comboWord, pairedWith } from '@/components/comboText'

export { pairedWith }

export const SITE_NAME = 'Combo Skin'
export const HOME_TITLE = `${SITE_NAME}: CS2 knife and glove combos with screenshots`

export type Page =
  | { page: 'home' }
  | { page: 'kind'; kind: Kind }
  | { page: 'type'; kind: Kind; name: string }
  /** `name` is "Specialist Gloves | Mogul"; `count` is left out until the combos have loaded. */
  | { page: 'combos'; kind: Kind; name: string; count?: number }
  | { page: 'document'; title: string }
  | { page: 'not-found' }

export function kindName(kind: Kind): 'Gloves' | 'Knives' {
  return kind === 'gloves' ? 'Gloves' : 'Knives'
}

/** "Specialist Gloves | Mogul" as people search it: "Specialist Gloves Mogul". Search engines read
 * " | " in a title as the start of the site's name and may cut what follows. */
export function plainName(name: string): string {
  return name.replace(/\s*\|\s*/g, ' ')
}

/** "Specialist Gloves Mogul: 3 CS2 knife combos – Combo Skin", "CS2 gloves: knife combos by glove
 * type – Combo Skin", ... */
export function pageTitle(page: Page): string {
  switch (page.page) {
    case 'home':
      return HOME_TITLE
    case 'kind': {
      const own = page.kind === 'gloves' ? 'glove' : 'knife'
      return `CS2 ${page.kind}: ${pairedWith(page.kind)} combos by ${own} type – ${SITE_NAME}`
    }
    case 'type':
      return `${page.name}: CS2 ${pairedWith(page.kind)} combos by finish – ${SITE_NAME}`
    case 'combos': {
      const paired = pairedWith(page.kind)
      return page.count === undefined
        ? `${plainName(page.name)}: CS2 ${paired} combos – ${SITE_NAME}`
        : `${plainName(page.name)}: ${page.count} CS2 ${paired} ${comboWord(page.count)} – ${SITE_NAME}`
    }
    case 'document':
      return `${page.title} – ${SITE_NAME}`
    case 'not-found':
      return `Page not found – ${SITE_NAME}`
  }
}
