/** An item's wear and pattern in the playground (spec 032): the wear names the finish's range
 * reaches, a float slider over that range, the pattern seed with "−", "+" and "Random", the
 * knife's named patterns, and "Reset". It sits under the choices, never over the view, so the item
 * stays in sight while it changes.
 *
 * A change is sent to the window once the visitor settles on it: a slider when let go (keys 400 ms
 * after the last), "−" and "+" 300 ms after the last press, the number field on Enter or leaving
 * it, and every other button at once. */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Dices, Minus, Plus } from 'lucide-react'
import type { Look } from './viewerItems'
import type { Side } from './Picker'
import { namedSeeds } from './patternSeeds'
import type { Pick } from './pair'
import { FLOAT_STEP, clampFloat, floatText, parseSeed, randomSeed, stepSeed, wearOf, wearsIn, type Range } from './wear'

const LABELS: Record<Side, string> = { gloves: 'Gloves', knife: 'Knife' }

const KEYS_MS = 400
const STEPS_MS = 300

// Focus shows as the hover's look, as on every button of the site (index.css).
const BUTTON =
  'flex items-center justify-center gap-1.5 shrink-0 min-h-11 min-w-11 roomy:min-h-8 roomy:min-w-8 px-2 rounded-lg ' +
  'bg-white/10 text-white text-sm hover:bg-white/20 focus-visible:bg-white/20 ' +
  'disabled:opacity-40 disabled:cursor-default cursor-pointer transition-colors'

const QUIET =
  'shrink-0 min-h-11 roomy:min-h-8 px-2 roomy:px-3 rounded-lg text-white/70 text-sm hover:text-white hover:bg-white/10 ' +
  'focus-visible:text-white focus-visible:bg-white/10 disabled:opacity-40 disabled:cursor-default cursor-pointer transition-colors'

const chip = (active: boolean) =>
  'shrink-0 min-h-11 roomy:min-h-8 px-3 rounded-full text-sm whitespace-nowrap cursor-pointer transition-colors ' +
  'disabled:opacity-40 disabled:cursor-default ' +
  (active
    ? 'bg-white text-black'
    : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white focus-visible:bg-white/20 focus-visible:text-white')

// On a phone the five wear chips share the row with "Reset".
const wearChip = (active: boolean) =>
  'flex-1 roomy:flex-none min-w-11 min-h-11 roomy:min-h-8 px-0 roomy:px-3 rounded-full text-sm cursor-pointer transition-colors ' +
  'disabled:opacity-40 disabled:cursor-default ' +
  (active
    ? 'bg-white text-black'
    : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white focus-visible:bg-white/20 focus-visible:text-white')

const sameLook = (a: Look, b: Look) => a.float === b.float && a.seed === b.seed

export function LookPanel({
  side,
  pick,
  range,
  look,
  enabled,
  onChange,
  onClose,
}: {
  side: Side
  /** The item's finish, for the knife's named patterns. */
  pick: Pick
  range: Range
  /** The look asked for: drawn, or loading. */
  look: Look
  /** False while a swap or a map or agent change loads. */
  enabled: boolean
  onChange(look: Look): void
  onClose(): void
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

  const later = (next: Look, ms: number) => {
    show(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => commit(next), ms)
  }

  const float = shown.float ?? range[0]
  const wear = wearOf(float)
  const named = side === 'knife' ? namedSeeds(pick) : []

  const onSlide = (value: number) => {
    const next = { ...shown, float: clampFloat(value, range) }
    // A drag is sent when let go; keys once they pause.
    if (dragging.current) show(next)
    else later(next, KEYS_MS)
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

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    // The panel takes Escape: the view stays open.
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }

  return (
    <section
      data-look-panel
      aria-label={`${label} wear and pattern`}
      onKeyDown={onKeyDown}
      className={`flex flex-col gap-2 mb-2 p-2 rounded-lg bg-white/5 roomy:w-96 ${side === 'knife' ? 'roomy:ml-auto' : ''}`}
    >
      <div className="flex items-center gap-1.5">
        <div role="group" aria-label="Wear" className="flex flex-1 gap-1.5">
          {wearsIn(range).map((option) => (
            <button
              key={option.wear.short}
              type="button"
              aria-label={option.wear.name}
              title={option.wear.name}
              aria-pressed={option.wear === wear}
              disabled={!enabled}
              onClick={() => commit({ ...shown, float: option.value })}
              className={wearChip(option.wear === wear)}
            >
              {option.wear.short}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!enabled}
          onClick={() => commit({ float: range[0], seed: 0 })}
          className={QUIET}
        >
          Reset
        </button>
      </div>
      <div className="flex items-center gap-3">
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
          className="flex-1 min-w-0 min-h-11 roomy:min-h-8 accent-white cursor-pointer disabled:opacity-40 disabled:cursor-default"
        />
        <span className="shrink-0 text-sm text-white tabular-nums">{`${floatText(float)} · ${wear.name}`}</span>
      </div>
      <div role="group" aria-label="Pattern" className="flex items-center gap-1.5">
        <span className="mr-1 text-sm text-white/60">Pattern</span>
        <button
          type="button"
          aria-label="Previous pattern"
          disabled={!enabled}
          onClick={() => later({ ...shown, seed: stepSeed(shown.seed, -1) }, STEPS_MS)}
          className={BUTTON}
        >
          <Minus aria-hidden className="w-4 h-4" />
        </button>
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
          className="w-16 min-h-11 roomy:min-h-8 px-2 rounded-lg bg-white/10 text-white text-sm text-center tabular-nums hover:bg-white/15 focus-visible:bg-white/15 disabled:opacity-40"
        />
        <button
          type="button"
          aria-label="Next pattern"
          disabled={!enabled}
          onClick={() => later({ ...shown, seed: stepSeed(shown.seed, 1) }, STEPS_MS)}
          className={BUTTON}
        >
          <Plus aria-hidden className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Random pattern"
          disabled={!enabled}
          onClick={() => commit({ ...shown, seed: randomSeed(shown.seed) })}
          className={`${BUTTON} roomy:px-3`}
        >
          <Dices aria-hidden className="w-4 h-4" />
          {/* On a phone the icon alone, so the row fits. */}
          <span className="hidden roomy:inline">Random</span>
        </button>
      </div>
      {named.length > 0 && (
        <div role="group" aria-label="Named patterns" className="flex flex-wrap gap-1.5">
          {named.map(({ name, seed }) => (
            <button
              key={name}
              type="button"
              aria-pressed={shown.seed === seed}
              disabled={!enabled}
              onClick={() => commit({ ...shown, seed })}
              className={chip(shown.seed === seed)}
            >
              {`${name} · ${seed}`}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
