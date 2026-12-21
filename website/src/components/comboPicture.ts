/** A combo screenshot's sources, shared by the app's cards and the prerendered combos pages (spec
 * 022), so both name the same files and the browser loads each picture once. Nothing here reads
 * the build's settings: the caller gives the image host's origin. */
import type { PublicCombo } from '@/api/client'

/** A combo card's width on the page: one column below 1024 px and two above. */
export const COMBO_SIZES = '(min-width: 1024px) 50vw, 100vw'

export interface ScreenshotSources {
  src: string
  srcSet: string
  width: number
  height: number
  /** The largest version, for the sitemap and structured data. */
  largest: string
}

/** `url` if it is on `origin`, else null. */
export function onOrigin(url: string | null | undefined, origin: string): string | null {
  if (!url) return null
  try {
    return new URL(url).origin === origin && url.startsWith(`${origin}/`) ? url : null
  } catch {
    return null
  }
}

/** A screenshot's `src` (the middle version), `srcset` and largest version, or null without a
 * screenshot or when any version is off `origin`. */
export function screenshotSourcesOn(
  screenshot: PublicCombo['screenshot'],
  origin: string,
): ScreenshotSources | null {
  if (!screenshot || screenshot.images.length === 0) return null
  if (screenshot.images.some((image) => onOrigin(image.url, origin) === null)) return null
  const middle = screenshot.images[Math.floor((screenshot.images.length - 1) / 2)]
  const largest = screenshot.images.reduce((best, image) => (image.width > best.width ? image : best))
  return {
    src: middle.url,
    srcSet: screenshot.images.map((image) => `${image.url} ${image.width}w`).join(', '),
    width: screenshot.width,
    height: screenshot.height,
    largest: largest.url,
  }
}
