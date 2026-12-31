import { scaleOf, type Bar } from '../bars'

const WIDTH = 700
const LEFT = 38
const BOTTOM = 18
const TOP = 16
const BAR = '#0b6b1a'
const number = (value: number) => value.toLocaleString('en-US')

/** The chart on paper: dark bars on white, with the highest one's number. `uncounted` is how many
 * of the first bars are from before counting began; `note` says so over them. */
export function DayChart({
  bars,
  uncounted,
  note,
  height,
}: {
  bars: Bar[]
  uncounted: number
  note: string
  height: number
}) {
  const max = Math.max(...bars.map((bar) => bar.value))
  const ticks = scaleOf(max)
  const top = ticks[ticks.length - 1]
  const y = (value: number) => height - BOTTOM - ((height - BOTTOM - TOP) * value) / top
  const slot = (WIDTH - LEFT) / bars.length
  const thick = Math.min(24, slot * 0.72)
  const every = Math.ceil(bars.length / 10)
  const highest = bars.findIndex((bar) => bar.value === max)
  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} width={WIDTH} height={height} className="block text-[9px] tabular-nums">
      <defs>
        <pattern id="unfinished" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1.6" height="4" fill={BAR} />
        </pattern>
      </defs>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={LEFT} x2={WIDTH} y1={y(tick)} y2={y(tick)} stroke={tick ? '#e2e2e2' : '#777'} strokeWidth={tick ? 0.7 : 1} />
          <text x={LEFT - 6} y={y(tick) + 3} textAnchor="end" fill="#555">
            {number(tick)}
          </text>
        </g>
      ))}
      {uncounted > 0 && (
        <g>
          <rect x={LEFT} y={TOP} width={uncounted * slot} height={y(0) - TOP} fill="#f1f1f1" />
          <text x={LEFT + (uncounted * slot) / 2} y={(TOP + y(0)) / 2 + 3} textAnchor="middle" fill="#444" fontSize="10">
            {note}
          </text>
        </g>
      )}
      {bars.map((bar, i) => {
        const x = LEFT + (i + 0.5) * slot
        const tall = y(0) - y(bar.value)
        const round = Math.min(3, thick / 2, tall)
        return (
          <g key={i}>
            {bar.value > 0 && (
              <path
                d={`M${x - thick / 2},${y(0)}v${round - tall}q0,${-round} ${round},${-round}h${thick - 2 * round}q${round},0 ${round},${round}v${tall - round}z`}
                fill={bar.unfinished ? 'url(#unfinished)' : BAR}
                stroke={bar.unfinished ? BAR : undefined}
                strokeWidth="0.8"
                data-bar
                data-unfinished={bar.unfinished || undefined}
              />
            )}
            {i === highest && max > 0 && (
              <text x={x} y={y(bar.value) - 5} textAnchor="middle" fill="#111" fontWeight="600" fontSize="10">
                {number(bar.value)}
              </text>
            )}
            {i % every === 0 && (
              <text x={x} y={height - 4} textAnchor="middle" fill="#555">
                {bar.date}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
