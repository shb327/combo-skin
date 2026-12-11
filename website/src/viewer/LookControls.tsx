/** An item's float and pattern in the playground (spec 032), each in a box of its own in the
 * choices' look: a slider over the finish's float range with the float beside it, and the pattern
 * seed between "−" and "+". They sit beside the item's choice, never over the view, so the item
 * stays in sight while it changes.
 *
 * A change is sent to the window once the visitor settles on it: the slider when let go (keys
 * 400 ms after the last), "−" and "+" 300 ms after the last press, the seed on Enter or on leaving
 * the field. With a viewer that draws them live (`live`, spec 033), a drag goes to `onLive` as it
 * moves and to `onChange` when let go, and each key, "−" and "+" is sent at once; the seed field
 * still waits for Enter or blur. Holding "−" or "+" keeps stepping (live: each step sent; else one
 * change once let go). */
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { Look } from './viewerItems'
import type { Side } from './Picker'
import { FLOAT_STEP, clampFloat, floatText, parseSeed, stepSeed, wearOf, type Range } from './wear'

const LABELS: Record<Side, string> = { gloves: 'Gloves', knife: 'Knife' }

const KEYS_MS = 400
const STEPS_MS = 300
/** Holding "−" or "+": the first repeat, then one step each. */
const HOLD_MS = 400
const REPEAT_MS = 80

/** A box in the choice buttons' look. */
const BOX = 'flex items-center h-11 rounded-lg bg-white/10'

// Focus shows as the hover's look, as on every button of the site (index.css).
// A long press steps the seed: no text selection, double-tap zoom or callout on a phone.
const STEP =
  'flex items-center justify-center shrink-0 min-h-11 w-11 rounded-lg text-white/70 ' +
  'select-none touch-manipulation [-webkit-touch-callout:none] ' +
  'hover:text-white hover:bg-white/10 focus-visible:text-white focus-visible:bg-white/10 ' +
  'disabled:opacity-40 disabled:cursor-default cursor-pointer transition-colors'

const sameLook = (a: Look, b: Look) => a.float === b.float && a.seed === b.seed

export function LookControls({
  side,
  range,
  look,
  enabled,
  live = false,
  onChange,
  onLive,
  className = '',
}: {
  side: Side
  range: Range
  /** The look asked for: drawn, or loading. */
  look: Look
  /** False while a swap or a map or agent change loads. */
  enabled: boolean
  /** The viewer draws floats and seeds live. */
  live?: boolean
  onChange(look: Look): void
  /** The look while dragging, with `live`: only the window hears it, not the playground's state. */
  onLive?(look: Look): void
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
  const latest = useRef({ look, shown, onChange, onLive })
  useEffect(() => {
    latest.current = { look, shown, onChange, onLive }
  })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const dragging = useRef(false)
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** Ends a hold of "−" or "+" (null: none). */
  const endHold = useRef<(() => void) | null>(null)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      clearTimeout(holdTimer.current)
      endHold.current?.()
    },
    [],
  )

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

  const later = (next: Look, ms: number) => {
    show(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => commit(next), ms)
  }

  // From the latest shown look, not this render's: several events may come before React renders.
  const onSlide = (value: number) => {
    const next = { ...latest.current.shown, float: clampFloat(value, range) }
    // A drag is sent when let go (live: drawn as it moves); keys once they pause (live: each one).
    if (dragging.current) {
      show(next)
      if (live) latest.current.onLive?.(next)
    } else if (live) commit(next)
    else later(next, KEYS_MS)
  }

  /** One step of the seed; false at 0 or 1000. Live, each is sent; else held steps wait for the
   * hold to end, and others are sent 300 ms after the last. */
  const step = (by: number): boolean => {
    const current = latest.current.shown
    const next = { ...current, seed: stepSeed(current.seed, by) }
    if (next.seed === current.seed) return false
    if (live) commit(next)
    else if (endHold.current) {
      clearTimeout(timer.current)
      show(next)
    } else later(next, STEPS_MS)
    return true
  }

  /** "−" or "+" held with the main button, a finger or a pen: a step now, then repeats. */
  const hold = (by: number, button: number) => {
    if (button !== 0) return
    endHold.current?.()
    const letGo = () => {
      window.removeEventListener('pointerup', letGo)
      window.removeEventListener('pointercancel', letGo)
      clearTimeout(holdTimer.current)
      endHold.current = null
      if (!live) later(latest.current.shown, STEPS_MS)
    }
    endHold.current = letGo
    window.addEventListener('pointerup', letGo)
    window.addEventListener('pointercancel', letGo)
    const repeat = (ms: number) => {
      holdTimer.current = setTimeout(() => {
        if (endHold.current === letGo && step(by)) repeat(REPEAT_MS)
      }, ms)
    }
    step(by)
    repeat(HOLD_MS)
  }

  /** The button's own buttons: a press is handled on pointer down, so only a keyboard's click
   * (detail 0) steps on click. */
  const stepper = (by: number) => ({
    onPointerDown: (event: PointerEvent) => hold(by, event.button),
    onClick: (event: MouseEvent) => {
      if (event.detail === 0) step(by)
    },
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
  })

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
    <div role="group" aria-label={`${label} float and pattern`} className={`flex flex-wrap gap-2 min-w-0 ${className}`}>
      <div data-look-box className={`${BOX} flex-1 min-w-36 gap-3 px-3`}>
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
          className="flex-1 min-w-0 min-h-11 accent-white cursor-pointer disabled:opacity-40 disabled:cursor-default"
        />
        {/* The label over the value, as the choices show the type over the finish. */}
        <span title={wear.name} className="flex flex-col items-end shrink-0 leading-tight">
          <span aria-hidden className="text-xs text-white/60">
            Float
          </span>
          <span className="text-sm text-white tabular-nums">{floatText(float)}</span>
        </span>
      </div>
      <div data-look-box className={`${BOX} flex-1 roomy:flex-none justify-between`}>
        <button type="button" aria-label="Previous pattern" disabled={!enabled} {...stepper(-1)} className={STEP}>
          <Minus aria-hidden className="w-4 h-4" />
        </button>
        <label className="flex flex-col items-center justify-center min-w-0 leading-tight cursor-text">
          <span aria-hidden className="text-xs text-white/60">
            Pattern
          </span>
          <input
            type="text"
            inputMode="numeric"
            aria-label={`${label} pattern seed`}
            value={seedText}
            disabled={!enabled}
            onChange={(event) => setSeedText(event.target.value)}
            onBlur={typed}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              typed()
            }}
            className="w-14 p-0 bg-transparent text-white text-base leading-5 roomy:text-sm text-center tabular-nums disabled:opacity-40"
          />
        </label>
        <button type="button" aria-label="Next pattern" disabled={!enabled} {...stepper(1)} className={STEP}>
          <Plus aria-hidden className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

/** A Vanilla knife's place beside its choice: the same two boxes, dimmed, saying it has no wear
 * or pattern, so the row keeps its shape. */
export function NoLook({ className = '' }: { className?: string }) {
  const value = 'text-sm text-white/60'
  return (
    <div data-look-none className={`flex flex-wrap gap-2 min-w-0 ${className}`}>
      <div data-look-box className="flex flex-1 min-w-36 items-center justify-end h-11 px-3 rounded-lg bg-white/8">
        <span className="flex flex-col items-end leading-tight">
          <span className="text-xs text-white/50">Float</span>
          <span className={value}>No wear on Vanilla</span>
        </span>
      </div>
      <div data-look-box className="flex flex-1 roomy:flex-none roomy:w-36 items-center justify-center h-11 rounded-lg bg-white/8">
        <span className="flex flex-col items-center leading-tight">
          <span className="text-xs text-white/50">Pattern</span>
          <span className={value}>None</span>
        </span>
      </div>
    </div>
  )
}
