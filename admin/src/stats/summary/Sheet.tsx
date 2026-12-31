import { useId, type ReactNode } from 'react'
import { screenshotUrl } from '../../api/screenshots'
import logo from '../../logo.svg'
import { barsOf, isWeekly } from '../bars'
import type { Measure, StatsSummary } from '../queries'
import { DayChart } from './DayChart'
import { dateName, lengthOf, periodName } from './period'
import type { Share, Visits } from './visits'

const NUMBERS: [Measure, string][] = [
  ['item_views', 'Finish pages opened'],
  ['combo_views', 'Combos looked at'],
  ['views_3d', '3D views'],
  ['playground_opens', 'Playground opens'],
  ['searches', 'Searches'],
]
const number = (value: number) => value.toLocaleString('en-US')

type By = 'views' | 'views_3d'
const COLUMN: Record<By, string> = { views: 'Views', views_3d: '3D views' }
const SMALL = 'text-[9px] text-[#555]'

/** "▲ 18%", against the period before. */
function changeOf(now: number, before: number): string {
  if (now === before) return 'No change'
  if (!before) return 'None before'
  const percent = Math.round((100 * (now - before)) / before)
  return percent === 0 ? 'No change' : `${percent > 0 ? '▲' : '▼'} ${number(Math.abs(percent))}%`
}

/** A part of the sheet under a ruled heading. `aside` says what its numbers are; `name` names it
 * where the heading alone doesn't tell it from another. */
function Part({ title, aside, name, children }: { title: string; aside?: string; name?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-label={name} aria-labelledby={name ? undefined : id} className="min-w-0">
      <div className="flex items-baseline justify-between border-b border-[#111] pb-1">
        <h2 id={id} className="text-[12px] font-bold">
          {title}
        </h2>
        {aside && <span className="text-[9px] font-medium text-[#555]">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

const Nothing = () => <p className="pt-2 text-[10px] text-[#555]">None in this period.</p>

function Combos({ title, some, by }: { title: string; some: StatsSummary['combos']['by_views']; by: By }) {
  return (
    <Part title={title} aside={COLUMN[by]}>
      {some.length === 0 && <Nothing />}
      <ol>
        {some.slice(0, 3).map((combo) => {
          const smallest = [...(combo.screenshot?.images ?? [])].sort((a, b) => a.width - b.width)[0]
          const src = screenshotUrl(smallest?.url)
          return (
            <li key={combo.id} className="flex items-center gap-2.5 border-b border-[#ddd] py-1.5">
              {src ? (
                <img src={src} alt="" className="h-[54px] w-24 shrink-0 rounded-[3px] bg-[#eee] object-cover" />
              ) : (
                <span className="h-[54px] w-24 shrink-0 rounded-[3px] bg-[#eee]" />
              )}
              <span className="min-w-0 flex-1 text-[10px] leading-[13px]">
                {[combo.glove, combo.knife].map((one, i) => (
                  <span key={i} className={`block ${i ? 'mt-1' : ''}`}>
                    <b className="block truncate font-semibold">{one.display_name}</b>
                    <span className="block truncate text-[#555]">{one.type_name}</span>
                  </span>
                ))}
              </span>
              <span className="text-[12px] font-bold tabular-nums">{number(combo[by])}</span>
            </li>
          )
        })}
      </ol>
    </Part>
  )
}

function Finishes({ title, some, by }: { title: string; some: StatsSummary['gloves']['by_views']; by: By }) {
  return (
    <Part title={title} aside={COLUMN[by]} name={`${title} by ${by === 'views' ? 'views' : '3D views'}`}>
      {some.length === 0 && <Nothing />}
      <ol>
        {some.slice(0, 5).map((one) => (
          <li key={`${one.type_slug}/${one.finish_slug}`} className="flex items-center gap-2 border-b border-[#ddd] py-[3px] text-[9.5px] leading-[12px]">
            <span className="min-w-0 flex-1">
              <b className="block truncate font-semibold">{one.display_name}</b>
              <span className="block truncate text-[#555]">{one.type_name}</span>
            </span>
            <span className="font-semibold tabular-nums">{number(one[by])}</span>
          </li>
        ))}
      </ol>
    </Part>
  )
}

function Shares({ title, some, total }: { title: string; some: Share[]; total: number }) {
  if (!some.length) return null
  return (
    <div className="min-w-0">
      <h3 className="text-[9.5px] font-semibold text-[#555]">{title}</h3>
      <ol className="mt-0.5 text-[10px] leading-[15px]">
        {some.slice(0, 5).map(({ name, visits }, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className="truncate">{name}</span>
            <span className="font-semibold tabular-nums">{Math.min(100, Math.round((100 * visits) / total))}%</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Why there is no change to show, or what the change is from. */
function comparison(length: number, uncounted: number, { before, counted_from }: StatsSummary): string {
  if (!counted_from) return 'Nothing was counted yet.'
  const started = `Counting started on ${dateName(counted_from)}`
  if (uncounted === length) return `${started}, after this period.`
  if (uncounted) return `${started}, so these are the numbers of ${length - uncounted} of the ${length} days.`
  if (!before) return "No change is shown: the period before this one wasn't fully counted."
  return `▲ ▼ Compared with the ${length === 1 ? 'day' : `${length} days`} before.`
}

/** What the chart's marks mean. */
function notesOf(days: StatsSummary['days'], weekly: boolean): string[] {
  const unfinished = days.filter((day) => day.unfinished)
  const full = days.filter((day) => day.full)
  const rest = days.length % 7
  const names = full.length > 5 ? `${full.length} days` : full.map(({ day }) => dateName(day, 'month')).join(', ')
  return [
    ...(weekly && rest ? [`The last bar has ${rest === 1 ? '1 day' : `${rest} days`}.`] : []),
    ...(unfinished.length
      ? [`Striped: ${unfinished.length === 1 ? `${dateName(unfinished[0].day, 'month')} is` : 'these days are'} not final yet.`]
      : []),
    ...(full.length ? [`Counting stopped early on ${names}, so the real numbers are higher.`] : []),
  ]
}

/** The report: one A4 page, made to be printed. Dark on white, and nothing is said by colour
 * alone. */
export function Sheet({ summary, visits }: { summary: StatsSummary; visits: Visits | null }) {
  const { first, last, days, totals, before, library, counted_from } = summary
  const length = lengthOf(summary)
  const uncounted = counted_from ? days.filter(({ day }) => day < counted_from).length : days.length
  const weekly = isWeekly(days)
  const bars = barsOf(days, 'combo_views')
  return (
    <article className="flex h-[1122px] w-[794px] flex-col overflow-hidden bg-white text-[#111] [page:summary] [print-color-adjust:exact]">
      <header className="flex items-center justify-between bg-[#0a0a0c] px-[47px] py-4 text-white">
        <img src={logo} alt="Combo Skin" className="h-[46px] w-auto" />
        <div className="text-right">
          <h1 className="text-[17px] font-bold">{periodName({ first, last })}</h1>
          <p className="mt-0.5 text-[11px] font-medium">Site summary · combo.skin</p>
        </div>
      </header>
      <div className="flex flex-1 flex-col justify-between px-[47px] pt-4 pb-5">
        <section>
          <ul aria-label="Totals" className="grid grid-cols-5 gap-3">
            {NUMBERS.map(([key, label]) => (
              <li key={key}>
                <span className="block text-[24px] leading-7 font-bold">{number(totals[key])}</span>
                <span className="block text-[10px] font-medium">{label}</span>
                {before && <span className="block text-[10px] font-semibold text-[#444]">{changeOf(totals[key], before[key])}</span>}
              </li>
            ))}
          </ul>
          <p className={`mt-1.5 ${SMALL}`}>{comparison(length, uncounted, summary)}</p>
          <p className="mt-2.5 rounded-[3px] border border-[#bbb] px-3 py-1.5 text-[11px]">
            <span className="mr-3 font-medium text-[#555]">In the library today</span>
            <b>{number(library.combos)}</b> combos <span className="mx-1.5 text-[#999]">·</span> <b>{number(library.gloves)}</b> glove finishes{' '}
            <span className="mx-1.5 text-[#999]">·</span> <b>{number(library.knives)}</b> knife finishes
          </p>
        </section>
        <Part title={`Combos looked at per ${weekly ? 'week' : 'day'}`}>
          <div className="mt-1">
            <DayChart
              bars={bars}
              uncounted={weekly ? Math.floor(uncounted / 7) : uncounted}
              note={counted_from ? `Not counted before ${dateName(counted_from, 'month')}` : 'Not counted yet'}
              height={visits ? 158 : 250}
            />
          </div>
          {notesOf(days, weekly).map((note) => (
            <p key={note} className={SMALL}>
              {note}
            </p>
          ))}
        </Part>
        <div className="grid grid-cols-2 gap-6">
          <Combos title="Top combos by views" some={summary.combos.by_views} by="views" />
          <Combos title="Top combos by 3D views" some={summary.combos.by_3d_views} by="views_3d" />
        </div>
        <div className="grid grid-cols-4 gap-4">
          <Finishes title="Top gloves" some={summary.gloves.by_views} by="views" />
          <Finishes title="Top gloves" some={summary.gloves.by_3d_views} by="views_3d" />
          <Finishes title="Top knives" some={summary.knives.by_views} by="views" />
          <Finishes title="Top knives" some={summary.knives.by_3d_views} by="views_3d" />
        </div>
        {visits && (
          <Part title="Where visitors come from">
            <div className="mt-2 grid grid-cols-[110px_1fr_1fr_1fr] gap-7">
              <div>
                <span className="block text-[24px] leading-7 font-bold">{number(visits.total)}</span>
                <span className="block text-[10px] font-medium">Visits</span>
              </div>
              <Shares title="Countries" some={visits.countries} total={visits.total} />
              <Shares title="Devices" some={visits.devices} total={visits.total} />
              <Shares title="Traffic sources" some={visits.sources} total={visits.total} />
            </div>
          </Part>
        )}
        <footer className="flex justify-between gap-6 border-t border-[#bbb] pt-1.5 text-[8.5px] text-[#555]">
          <span>
            Daily totals in UTC, counted without cookies. Blockers can hide some.
            {visits && ' Visits are from Cloudflare Web Analytics.'}
          </span>
          <span className="shrink-0">Made on {dateName(summary.made_on)}</span>
        </footer>
      </div>
    </article>
  )
}
