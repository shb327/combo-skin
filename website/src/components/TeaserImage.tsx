/** The playground's teaser: the starting combo's published screenshot (Sport Gloves | Hedge Maze
 * with Karambit | Vanilla), bundled in its three versions so the home page needs no data for it.
 * The window shows the same picture until the 3D view's first frame. */
import start640 from '@/assets/playground/start-640.webp'
import start1280 from '@/assets/playground/start-1280.webp'
import start1920 from '@/assets/playground/start-1920.webp'

/** Its width: the home page's content column (the home sections' side padding). The section and
 * the playground's view use the same, so the view reuses the file the section loaded. */
export const TEASER_SIZES =
  '(min-width: 1024px) calc(100vw - 352px), (min-width: 768px) calc(100vw - 128px), calc(100vw - 32px)'

const SRC_SET = `${start640} 640w, ${start1280} 1280w, ${start1920} 1920w`

export function TeaserImage({
  sizes = TEASER_SIZES,
  alt = '',
  className,
}: {
  sizes?: string
  alt?: string
  className?: string
}) {
  return (
    <img
      src={start1280}
      srcSet={SRC_SET}
      sizes={sizes}
      width={1920}
      height={1080}
      alt={alt}
      className={className}
      draggable={false}
      loading="lazy"
      decoding="async"
    />
  )
}
