/** What a 3D window draws: a combo, or one of the playground's pairs. */
import type { ReactNode } from 'react'
import type { PublicCombo } from '@/api/client'
import { ComboImage } from '@/components/ComboImage'
import { itemName } from '@/components/comboText'
import { viewerCombo, type ViewerCombo } from './params'

export interface ViewTarget {
  /** The visit's key for what the viewer cannot draw: a combo's id, or a pair's key. */
  key: string
  name: string
  /** A library combo's rating; null for a pair outside the library. */
  rating: number | null
  /** The viewer's fields: both items' indexes, floats and seeds. */
  fields: ViewerCombo
  /** Shown until the first frame, and after a failure. */
  picture(alt: string, sizes: string): ReactNode
}

export function comboTarget(combo: PublicCombo): ViewTarget {
  return {
    key: combo.id,
    name: `${itemName(combo.glove)} with ${itemName(combo.knife)}`,
    rating: combo.rating,
    fields: viewerCombo(combo),
    picture: (alt, sizes) => <ComboImage combo={combo} alt={alt} sizes={sizes} />,
  }
}
