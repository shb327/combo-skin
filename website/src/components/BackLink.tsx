import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { backLabel, levelAbove, type Level } from '@/meta/trail'

/** The way back above a browse page's title: a link one level up its trail. `gap` is the space
 * under it. The link's press area reaches past its text, 44 px tall, and the arrow, which has 3 px
 * of air in its box, starts where the title does. */
export function BackLink({ trail, gap = 'mb-2 md:mb-3' }: { trail: Level[]; gap?: string }) {
  const up = levelAbove(trail)
  return (
    <nav aria-label="Back" className={`flex -mt-5 md:-mt-2 text-sm ${gap}`}>
      <Link
        to={up.path}
        aria-label={backLabel(up)}
        className="relative -ml-[3px] flex items-center gap-2 font-medium text-white/60 hover:text-white focus-visible:text-white transition-colors before:absolute before:-inset-x-2 before:-inset-y-3"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {up.name}
      </Link>
    </nav>
  )
}
