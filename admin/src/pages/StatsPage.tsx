import { useState } from 'react'
import { useNavigate } from 'react-router'
import { errorMessage } from '../api/errors'
import { SECONDARY } from '../combos/styles'
import { QueryState } from '../combos/ui'
import { useTitle } from '../components/useTitle'
import { barsOf, isWeekly, type Bar } from '../stats/bars'
import { Chart } from '../stats/Chart'
import { InThe3dViews, MostPopular, type Order } from '../stats/Lists'
import { useCollectStats, useStats, type Measure, type Range, type Stats } from '../stats/queries'
import { SummaryDialog } from '../stats/summary/SummaryDialog'
import { CollectingState } from '../submissions/Collecting'

const RANGES: [Range, string][] = [
  ['7', '7 days'],
  ['30', '30 days'],
  ['90', '90 days'],
  ['all', 'All time'],
]
const MEASURES: [Measure, string][] = [
  ['item_views', 'Item page views'],
  ['combo_views', 'Combo views'],
  ['views_3d', '3D views'],
  ['playground_opens', 'Playground opens'],
  ['searches', 'Searches'],
]
const ORDERS: [Order, string][] = [
  ['by_views', 'By views'],
  ['by_3d_views', 'By 3D views'],
]

/** Buttons of which one is on. */
function Choice<Value extends string>({
  label,
  choices,
  chosen,
  onChoose,
}: {
  label: string
  choices: [Value, string][]
  chosen: Value
  onChoose(value: Value): void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {choices.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === chosen}
          className={`${SECONDARY} aria-pressed:border-accent aria-pressed:text-accent`}
          onClick={() => onChoose(value)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** What the marks in the chart mean. */
function notes(bars: Bar[], weekly: boolean): string[] {
  const unfinished = bars.filter((bar) => bar.unfinished)
  const onlyLast = unfinished.length === 1 && unfinished[0] === bars.at(-1)
  return [
    ...(onlyLast ? [`The paler bar is ${weekly ? 'this week' : 'today'}, still counting.`] : []),
    ...(unfinished.length && !onlyLast ? ["The paler bars aren't final yet."] : []),
    ...(bars.some((bar) => bar.full) ? ["! The day's limit was reached, so counting stopped early."] : []),
  ]
}

function Numbers({ stats }: { stats: Stats }) {
  const [measure, setMeasure] = useState<Measure>('combo_views')
  const [order, setOrder] = useState<Order>('by_views')
  const label = MEASURES.find(([value]) => value === measure)![1]
  const weekly = isWeekly(stats.days)
  const bars = barsOf(stats.days, measure)
  const nothing = Object.values(stats.totals).every((total) => total === 0)
  return (
    <>
      <div role="group" aria-label="Show in the chart" className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {MEASURES.map(([value, text]) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === measure}
            className="rounded-lg border border-white/10 px-4 py-3.5 text-left hover:border-white/30 aria-pressed:border-accent"
            onClick={() => setMeasure(value)}
          >
            <span className="block text-2xl font-semibold">{stats.totals[value].toLocaleString('en-US')}</span>{' '}
            <span className="block text-sm text-white/70">{text}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 rounded-lg border border-white/10 p-5">
        <h2 className="font-semibold">
          {label} per {weekly ? 'week' : 'day'}
        </h2>
        {stats.totals[measure] > 0 && <Chart bars={bars} />}
        <div className="mt-2 text-[13px] text-white/60">
          {stats.totals[measure] > 0 ? (
            notes(bars, weekly).map((note) => <p key={note}>{note}</p>)
          ) : (
            <p>{nothing ? 'Nothing counted yet.' : 'Nothing counted in this range.'}</p>
          )}
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Most popular</h2>
        <Choice label="Order" choices={ORDERS} chosen={order} onChoose={(value) => setOrder(value)} />
      </div>
      <MostPopular stats={stats} order={order} />
      <h2 className="mt-7 text-lg font-semibold">In the 3D views</h2>
      <InThe3dViews stats={stats} />
    </>
  )
}

/** How the website is used: daily totals, collected from the inbox (spec 041). */
export function StatsPage() {
  useTitle('Stats')
  const [range, setRange] = useState<Range>('30')
  const stats = useStats(range)
  const collect = useCollectStats()
  const navigate = useNavigate()
  const [making, setMaking] = useState(false)
  return (
    <section>
      <h1 className="text-2xl font-semibold">Stats</h1>
      <p className="mt-2 text-white/70">What people open on the website, as daily totals. Days are in UTC.</p>
      {stats.data && <CollectingState state={stats.data} busy={collect.isPending} onCollect={() => collect.mutate()} />}
      {collect.error && (
        <p role="alert" className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm">
          {errorMessage(collect.error)}
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <Choice label="Range" choices={RANGES} chosen={range} onChoose={(value) => setRange(value)} />
        {stats.data && (
          <button type="button" className={SECONDARY} onClick={() => setMaking(true)}>
            Make a report
          </button>
        )}
      </div>
      {stats.data ? (
        <Numbers stats={stats.data} />
      ) : (
        <QueryState error={stats.error} onRetry={() => void stats.refetch()} />
      )}
      {making && stats.data && (
        <SummaryDialog
          countedFrom={stats.data.counted_from}
          onCancel={() => setMaking(false)}
          onMake={({ first, last }, visits) =>
            void navigate(`/stats/summary?first=${first}&last=${last}`, { state: { visits } })
          }
        />
      )}
    </section>
  )
}
