/** The 3D view's progress bar with its caption: in the window's loader, and in the playground's
 * teaser before the window's code has arrived. Indeterminate until the first file has finished,
 * then the share of files loaded, only ever forward, and held at 95% until the view is drawn (the
 * viewer finds more files as it goes, so its total grows). Moved by `transform` alone. */
import { useState } from 'react'
import { forwardShare } from './forwardShare'

export function LoadingBar({
  loaded,
  total,
  text,
  done = false,
  className = 'w-40',
}: {
  loaded: number
  total: number
  /** What is loading, under the bar. */
  text: string
  /** Drawn: the bar is on its way out and is no longer a progress bar. */
  done?: boolean
  /** The bar's width. */
  className?: string
}) {
  const [share, setShare] = useState(() => forwardShare(null, loaded, total))
  const next = forwardShare(share, loaded, total)
  if (next !== share) setShare(next)

  return (
    <div className={`flex flex-col items-center gap-2 ${className}`}>
      <div
        {...(done
          ? {}
          : {
              role: 'progressbar',
              'aria-label': '3D view download',
              'aria-valuemin': 0,
              'aria-valuemax': 100,
              ...(next === null ? {} : { 'aria-valuenow': next }),
            })}
        className="relative h-1 w-full rounded-full bg-white/15 overflow-hidden"
      >
        {next === null ? (
          <div data-indeterminate className="loading-bar-slide absolute inset-y-0 left-0 w-1/3 rounded-full bg-accent" />
        ) : (
          <div
            data-fill
            className="absolute inset-0 rounded-full bg-accent origin-left transition-transform duration-300"
            style={{ transform: `scaleX(${next / 100})` }}
          />
        )}
      </div>
      <p className="text-white/70 text-xs roomy:text-sm">{text}</p>
    </div>
  )
}
