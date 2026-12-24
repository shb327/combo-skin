/** What a 3D window draws: a combo, or one of the playground's pairs. */
import type { ReactNode } from 'react'
import type { ComboItem, PublicCombo } from '@/api/client'
import { pictureUrl } from '@/api/images'
import { ComboImage } from '@/components/ComboImage'
import { itemName } from '@/components/comboText'
import { comboAgent, viewerCombo, type ViewerCombo } from './params'

/** A finish's catalog picture: our copy, then the game's. */
export interface Picture {
  src: string | null
  fallback: string | null
}

export interface ViewTarget {
  /** The visit's key for what the viewer cannot draw: a combo's id, or a pair's key. */
  key: string
  name: string
  /** A library combo's rating; null for a pair outside the library. */
  rating: number | null
  /** The viewer's fields: both items' indexes, floats and seeds. */
  fields: ViewerCombo
  /** The agent a combo's window opens on; null when its data has none (the viewer's default).
   * Absent for a pair, which is drawn on the agent picked in the playground. */
  agent?: number | null
  /** Shown until the first frame, and after a failure. */
  picture(alt: string, sizes: string): ReactNode
  /** The loader's pictures of the glove and knife finishes. */
  finishes: { gloves: Picture; knife: Picture }
}

const itemPicture = (item: ComboItem): Picture => ({
  src: pictureUrl(item.image_url),
  fallback: pictureUrl(item.fallback_image_url),
})

/** A combo's finish pictures, as its card shows them. */
export const comboFinishes = (combo: PublicCombo): ViewTarget['finishes'] => ({
  gloves: itemPicture(combo.glove),
  knife: itemPicture(combo.knife),
})

export function comboTarget(combo: PublicCombo): ViewTarget {
  return {
    key: combo.id,
    name: `${itemName(combo.glove)} with ${itemName(combo.knife)}`,
    rating: combo.rating,
    fields: viewerCombo(combo),
    agent: comboAgent(combo),
    picture: (alt, sizes) => <ComboImage combo={combo} alt={alt} sizes={sizes} />,
    finishes: comboFinishes(combo),
  }
}
