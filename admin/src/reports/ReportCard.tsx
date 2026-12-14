import { SECONDARY } from '../combos/styles'
import type { Report } from './queries'

const when = (value: string) => new Date(value).toLocaleString()

const size = ({ width, height, scale }: NonNullable<Report['screen']>) =>
  `${width} × ${height}${scale === null || scale === undefined ? '' : `, scale ${scale}`}`

/** One report. Everything a visitor sent is shown as plain text, with no link made from it, and
 * in a <bdi>, so its writing direction stays inside it. */
export function ReportCard({
  report,
  busy,
  onDone,
  onDelete,
}: {
  report: Report
  busy: boolean
  onDone(done: boolean): void
  onDelete(): void
}) {
  const done = report.done_at !== null
  const facts: [string, string, boolean][] = [
    ['Contact', report.contact ?? 'No contact', report.contact !== null],
    ['Browser', report.browser || 'Not sent', report.browser !== ''],
    ...(report.screen ? [['Screen', size(report.screen), false] as [string, string, boolean]] : []),
    ...(report.window ? [['Window', size(report.window), false] as [string, string, boolean]] : []),
  ]
  return (
    <article className="rounded-lg border border-white/10 p-4">
      <div className="flex flex-wrap items-center gap-3 text-sm text-white/70">
        <time dateTime={report.received_at}>{when(report.received_at)}</time>
        <span className={`rounded-full border px-2 py-0.5 text-xs ${done ? 'border-white/15 text-white/50' : 'border-accent text-accent'}`}>
          {done ? 'Done' : 'New'}
        </span>
      </div>
      <p className="mt-3">
        <bdi data-text data-written className="whitespace-pre-wrap wrap-anywhere">
          {report.description}
        </bdi>
      </p>
      <dl className="mt-4 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {facts.map(([name, value, written]) => (
          <div key={name} className="contents">
            <dt className="text-white/50">{name}</dt>
            <dd className="min-w-0 wrap-anywhere text-white/80">{written ? <bdi data-written>{value}</bdi> : value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={SECONDARY} disabled={busy} onClick={() => onDone(!done)}>
          {done ? 'Mark new' : 'Mark done'}
        </button>
        <button type="button" className={SECONDARY} disabled={busy} onClick={onDelete}>
          Delete
        </button>
      </div>
    </article>
  )
}
