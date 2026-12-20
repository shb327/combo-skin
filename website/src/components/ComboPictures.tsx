import { useId, type ReactNode } from 'react'
import { Box } from 'lucide-react'
import type { PublicCombo } from '@/api/client'
import { useOpenViewer } from '@/viewer/open'
import { useViewerState } from '@/viewer/state'
import { hasWebGL2 } from '@/viewer/webgl'
import { ComboImage } from './ComboImage'
import { COMBO_SIZES } from './comboPicture'
import { itemName } from './comboText'


/** The top of a combo card: its screenshot (or the finish pictures), and "View in 3D", which
 * opens the combo in the 3D window over the page. The card keeps its screenshot. `alt` is the
 * screenshot's alt text; `priority` loads it at once, for the first card. */
export function ComboPictures({
  combo,
  alt,
  priority = false,
}: {
  combo: PublicCombo
  alt?: string
  priority?: boolean
}) {
  const [state] = useViewerState()
  const open = useOpenViewer()
  const name = `${itemName(combo.glove)} with ${itemName(combo.knife)}`
  const descriptionId = useId()
  const offered = open !== null && !state.noWebGL2 && !state.cannotDraw.has(combo.id) && hasWebGL2()

  return (
    <div className="relative w-full aspect-video bg-white/5 overflow-hidden">
      <ComboImage combo={combo} alt={alt ?? name} sizes={COMBO_SIZES} priority={priority} />
      {offered && (
        <div className="absolute top-2 right-2 md:top-3 md:right-3">
          <span id={descriptionId} className="sr-only">
            {name}
          </span>
          <Control label="View in 3D" describedBy={descriptionId} onClick={() => open(combo.id)}>
            <Box aria-hidden className="size-4.5 md:size-5" />
            <span>View in 3D</span>
          </Control>
        </div>
      )}
    </div>
  )
}

/** The box's control: white at about 60% opacity over a soft shadow, like the screenshots'
 * watermark. Its hover look, fully white over a slightly bigger and darker shadow, shows with the
 * pointer on it or anywhere on its card (the `group`), on devices that hover, and on keyboard
 * focus. On phones it can be tapped 8 px around it, 44 px tall. */
const CONTROL =
  'max-md:relative max-md:after:absolute max-md:after:-inset-2 ' +
  'flex items-center gap-1.5 px-2 py-1 rounded-md text-sm md:text-base font-semibold cursor-pointer ' +
  'text-white/60 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] transition-[color,filter] ' +
  'hover:text-white group-hover:text-white focus-visible:text-white in-focus-visible:text-white ' +
  'hover:drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] group-hover:drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] ' +
  'focus-visible:drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] in-focus-visible:drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]'

function Control({
  label,
  describedBy,
  onClick,
  children,
}: {
  label: string
  describedBy?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-describedby={describedBy}
      title={label}
      onClick={onClick}
      className={CONTROL}
    >
      {children}
    </button>
  )
}
