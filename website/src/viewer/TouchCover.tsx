/** Over the 3D view on touch-first devices, transparent (spec 044): a tap swings the knife, as a
 * click does with a mouse, and a long press inspects it. The viewer does nothing with touch, but
 * its canvas would take a swipe, even with no pointer events (Safari): on the cover, a swipe
 * scrolls the page (the playground). */
import { useEffect, useRef, type PointerEvent } from 'react'
import type { Action } from './messages'

const LONG_PRESS_MS = 450
/** A finger that moves further is swiping. */
const MOVE_PX = 10

export function TouchCover({
  enabled,
  onPlay,
}: {
  /** Whether a press starting now may play: false while nothing can, or for one that closes a list. */
  enabled(): boolean
  onPlay(action: Action): void
}) {
  /** The press that may still become a tap or a long press. */
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const latestPlay = useRef(onPlay)
  useEffect(() => {
    latestPlay.current = onPlay
  })

  const drop = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => drop, [])

  const onPointerDown = (event: PointerEvent) => {
    drop()
    // A second finger: a pinch.
    if (!event.isPrimary || !enabled()) return
    const timer = setTimeout(() => {
      press.current = null
      latestPlay.current('inspect')
    }, LONG_PRESS_MS)
    press.current = { x: event.clientX, y: event.clientY, timer }
  }
  const onPointerMove = (event: PointerEvent) => {
    const start = press.current
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_PX) drop()
  }
  const onPointerUp = () => {
    if (!press.current) return
    drop()
    onPlay('light')
  }

  return (
    <div
      data-touch-cover
      className="absolute inset-0 hidden touch:block touch-manipulation select-none [-webkit-touch-callout:none]"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={drop}
      onContextMenu={(event) => event.preventDefault()}
    />
  )
}
