import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { screenshotUrl } from '../api/screenshots'
import { Picture } from '../combos/Picture'
import { finishPath } from '../combos/paths'
import { mapName } from './names'
import type { Stats } from './queries'

export type Order = 'by_views' | 'by_3d_views'

interface Entry {
  key: string
  picture?: ReactNode
  /** One line each. */
  name: string[]
  to?: string
  numbers: number[]
}

const ROW = 'flex items-center gap-2.5 py-[7px]'

/** Entries with their numbers. `by` is the number they are in order of. */
function List({ title, columns, by = 0, entries }: { title: string; columns: string[]; by?: number; entries: Entry[] }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="rounded-lg border border-white/10 p-4">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h3 id={id} className="font-semibold">
          {title}
        </h3>
        <div className="flex gap-2.5 text-xs text-white/60">
          {columns.map((column) => (
            <span key={column} className="min-w-[42px] text-right">
              {column}
            </span>
          ))}
        </div>
      </div>
      {entries.length ? (
        <ul>
          {entries.map(({ key, picture, name, to, numbers }) => {
            const inside = (
              <>
                {picture}
                <span className="min-w-0 flex-1 text-sm leading-[18px]">
                  {name.map((line, i) => (
                    <span key={i} title={line} className={`block truncate ${i ? 'text-white/70' : ''}`}>
                      {line}
                    </span>
                  ))}
                </span>
                {numbers.map((value, i) => (
                  <span
                    key={i}
                    className={`min-w-[42px] shrink-0 text-right text-sm tabular-nums ${i === by ? 'font-semibold text-white' : 'text-white/60'}`}
                  >
                    {value.toLocaleString('en-US')}
                  </span>
                ))}
              </>
            )
            return (
              <li key={key} className="border-t border-white/7">
                {to ? (
                  <Link to={to} className={`${ROW} hover:bg-white/5`}>
                    {inside}
                  </Link>
                ) : (
                  <div className={ROW}>{inside}</div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-[13px] text-white/60">Nothing counted in this range.</p>
      )}
    </section>
  )
}

type Combo = Stats['combos'][Order][number]
type Finish = Stats['gloves'][Order][number]
type Shown = Omit<Finish, 'views' | 'views_3d'>

/** The smallest version of a combo's screenshot, or an empty box. */
function Shot({ screenshot }: Pick<Combo, 'screenshot'>) {
  const smallest = [...(screenshot?.images ?? [])].sort((a, b) => a.width - b.width)[0]
  const src = screenshotUrl(smallest?.url)
  const box = 'h-9 w-16 shrink-0 rounded bg-white/5'
  return src ? (
    <img src={src} alt="" loading="lazy" decoding="async" className={`${box} object-cover`} />
  ) : (
    <span aria-hidden="true" className={box} />
  )
}

const finishEntry = (one: Shown): Omit<Entry, 'numbers'> => ({
  key: `${one.type_slug}/${one.finish_slug}`,
  picture: <Picture url={one.image_url} fallback={one.fallback_image_url} size="row" />,
  name: [one.display_name, one.type_name],
})

export function MostPopular({ stats, order }: { stats: Stats; order: Order }) {
  const by = order === 'by_views' ? 0 : 1
  const columns = ['Views', '3D']
  const finishes = (some: Finish[]) =>
    some.map((one) => ({
      ...finishEntry(one),
      to: finishPath(one.kind, one.type_slug, one.finish_slug),
      numbers: [one.views, one.views_3d],
    }))
  return (
    <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <List
        title="Combos"
        columns={columns}
        by={by}
        entries={stats.combos[order].map(({ id, glove, knife, screenshot, views, views_3d }) => ({
          key: id,
          picture: <Shot screenshot={screenshot} />,
          name: [glove, knife].map((one) => `${one.type_name} | ${one.display_name}`),
          to: `/combos/${id}`,
          numbers: [views, views_3d],
        }))}
      />
      <List title="Gloves" columns={columns} by={by} entries={finishes(stats.gloves[order])} />
      <List title="Knives" columns={columns} by={by} entries={finishes(stats.knives[order])} />
    </div>
  )
}

export function InThe3dViews({ stats }: { stats: Stats }) {
  return (
    <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
      <List
        title="Picked in the playground"
        columns={['Picks']}
        entries={stats.playground.map((one) => ({ ...finishEntry(one), numbers: [one.picks] }))}
      />
      <List
        title="Maps picked"
        columns={['Picks']}
        entries={stats.maps.map(({ id, picks }) => ({ key: id, name: [mapName(id)], numbers: [picks] }))}
      />
      <List
        title="Agents picked"
        columns={['Picks']}
        entries={stats.agents.map(({ def_index, name, picks }) => ({
          key: String(def_index),
          name: name.split(' | '),
          numbers: [picks],
        }))}
      />
    </div>
  )
}
