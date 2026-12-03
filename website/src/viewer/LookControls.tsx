/** An item's float and pattern in the playground (spec 032): a slider over the finish's float
 * range with the float beside it, and the pattern seed. They sit beside the item's choice, never
 * over the view, so the item stays in sight while it changes.
 *
 * A change is sent to the window once the visitor settles on it: the slider when let go (keys
 * 400 ms after the last), the seed on Enter or on leaving the field. */
import { useEffect, useRef, useState } from 'react'
import type { Look } from './viewerItems'
import type { Side } from './Picker'
import { FLOAT_STEP, clampFloat, floatText, parseSeed, wearOf, type Range } from './wear'

const LABELS: Record<Side, string> = { gloves: 'Gloves', knife: 'Knife' }

const KEYS_MS = 400

const sameLook = (a: Look, b: Look) => a.float === b.float && a.seed === b.seed

export function LookControls({
  side,
  range,
  look,
  enabled,
  onChange,
  className = '',
}: {
  side: Side
  range: Range
  /** The look asked for: drawn, or loading. */
  look: Look
  /** False while a swap or a map or agent change loads. */
  enabled: boolean
  onChange(look: Look): void
  className?: string
}) {
  const label = LABELS[side]
  // What the controls show: the look asked for, or the visitor's change not sent yet.
  const [shown, setShown] = useState(look)
  const [seedText, setSeedText] = useState(String(look.seed))
  const [asked, setAsked] = useState(look)
  if (!sameLook(asked, look)) {
    setAsked(look)
    setShown(look)
    setSeedText(String(look.seed))
  }
  const latest = useRef({ look, shown, onChange })
  useEffect(() => {
    latest.current = { look, shown, onChange }
  })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dragging = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (next: Look) => {
    setShown(next)
    setSeedText(String(next.seed))
    latest.current.shown = next
  }

  const commit = (next: Look) => {
    clearTimeout(timer.current)
    show(next)
    if (!sameLook(next, latest.current.look)) latest.current.onChange(next)
  }

  const float = shown.float ?? range[0]
  const wear = wearOf(float)

  const onSlide = (value: number) => {
    const next = { ...shown, float: clampFloat(value, range) }
    show(next)
    // A drag is sent when let go; keys once they pause.
    if (dragging.current) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => commit(next), KEYS_MS)
  }

  const onGrab = () => {
    dragging.current = true
    const letGo = () => {
      window.removeEventListener('pointerup', letGo)
      window.removeEventListener('pointercancel', letGo)
      dragging.current = false
      commit(latest.current.shown)
    }
    window.addEventListener('pointerup', letGo)
    window.addEventListener('pointercancel', letGo)
  }

  const typed = () => commit({ ...shown, seed: parseSeed(seedText, shown.seed) })

  return (
    <div
      role="group"
      aria-label={`${label} float and pattern`}
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 ${className}`}
    >
      <div className="flex flex-1 items-center gap-2 min-w-24">
        <input
          type="range"
          aria-label={`${label} float`}
          aria-valuetext={`${floatText(float)}, ${wear.name}`}
          min={range[0]}
          max={range[1]}
          step={FLOAT_STEP}
          value={float}
          disabled={!enabled}
          onPointerDown={onGrab}
          onChange={(event) => onSlide(Number(event.target.value))}
          className="flex-1 min-w-0 min-h-11 roomy:min-h-9 accent-white cursor-pointer disabled:opacity-40 disabled:cursor-default"
        />
        <span title={wear.name} className="shrink-0 text-sm text-white tabular-nums">
          {floatText(float)}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Left out from 1280 to 1440 px, where the controls share the choices' row with little room. */}
        <span aria-hidden className="text-sm text-white/60 xl:hidden min-[90rem]:inline">
          Pattern
        </span>
        <input
          type="text"
          inputMode="numeric"
          aria-label={`${label} pattern seed`}
          title="Pattern"
          value={seedText}
          disabled={!enabled}
          onChange={(event) => setSeedText(event.target.value)}
          onBlur={typed}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            typed()
          }}
          className="w-14 min-h-11 roomy:min-h-9 px-2 rounded-lg bg-white/10 text-white text-sm text-center tabular-nums hover:bg-white/15 focus-visible:bg-white/15 disabled:opacity-40"
        />
      </div>
    </div>
  )
}
