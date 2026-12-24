import { useCallback, useState } from 'react'
import { scaleOf, type Bar } from './bars'

const HEIGHT = 230
const LEFT = 46
const BOTTOM = 24
const TOP = 8
/** Room for a date under the bars. */
const DATE = 74
/** Half of the widest tooltip, so that it stays inside. */
const TIP = 90

const number = (value: number) => value.toLocaleString('en-US')

/** The width of an element, as it changes. */
function useWidth() {
  const [width, setWidth] = useState(1110)
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** A bar for each day or week. Pointing at one, or tapping it, shows its number. */
export function Chart({ bars }: { bars: Bar[] }) {
  const [ref, width] = useWidth()
  const [pointed, setPointed] = useState<number | null>(null)

  const ticks = scaleOf(Math.max(...bars.map((bar) => bar.value)))
  const top = ticks[ticks.length - 1]
  const y = (value: number) => HEIGHT - BOTTOM - ((HEIGHT - BOTTOM - TOP) * value) / top
  const slot = (width - LEFT) / bars.length
  const thick = Math.min(24, Math.max(2, slot - 2))
  const every = Math.ceil(bars.length / ((width - LEFT) / DATE))
  const middle = (i: number) => LEFT + (i + 0.5) * slot
  const shown = pointed === null ? undefined : bars[pointed]

  return (
    <div ref={ref} className="relative mt-3.5">
      <svg
        viewBox={`0 0 ${width} ${HEIGHT}`}
        height={HEIGHT}
        className="block w-full overflow-visible text-xs tabular-nums"
        onPointerLeave={(event) => {
          // A finger leaves as it lifts: the number stays until another bar is tapped.
          if (event.pointerType !== 'touch') setPointed(null)
        }}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={LEFT} x2={width} y1={y(tick)} y2={y(tick)} className={tick ? 'stroke-white/8' : 'stroke-white/25'} />
            <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end" className="fill-white/60">
              {number(tick)}
            </text>
          </g>
        ))}
        {bars.map((bar, i) => {
          const height = y(0) - y(bar.value)
          const round = Math.min(4, thick / 2, height)
          const last = i === bars.length - 1
          const opacity = i === pointed ? 1 : bar.unfinished ? 0.45 : 0.85
          return (
            <g key={i}>
              {bar.value > 0 && (
                <path
                  d={`M${middle(i) - thick / 2},${y(0)}v${round - height}q0,${-round} ${round},${-round}h${thick - 2 * round}q${round},0 ${round},${round}v${height - round}z`}
                  className="fill-accent"
                  fillOpacity={opacity}
                  data-unfinished={bar.unfinished || undefined}
                />
              )}
              {bar.full && (
                <text x={middle(i)} y={y(bar.value) - 5} textAnchor="middle" className="fill-amber-300 font-semibold" data-full>
                  !
                </text>
              )}
              {(bars.length - 1 - i) % every === 0 && (
                <text
                  x={middle(i) + (last && bars.length > 7 ? thick / 2 : 0)}
                  y={HEIGHT - 4}
                  textAnchor={last && bars.length > 7 ? 'end' : 'middle'}
                  className="fill-white/60"
                >
                  {bar.date}
                </text>
              )}
              <rect
                x={LEFT + i * slot}
                y={0}
                width={slot}
                height={HEIGHT - BOTTOM}
                fill="transparent"
                data-bar
                onPointerEnter={() => setPointed(i)}
              />
            </g>
          )
        })}
      </svg>
      {shown && pointed !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-md border border-white/15 bg-[#1b1b1f] px-2.5 py-1.5 text-[13px] whitespace-nowrap"
          style={{ left: Math.min(width - TIP, Math.max(TIP, middle(pointed))), top: y(shown.value) - 8 }}
        >
          <b className="font-semibold text-white">{number(shown.value)}</b> · {shown.label}
        </div>
      )}
    </div>
  )
}
