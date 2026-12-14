import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useApi } from '../api/useApi'
import { SECONDARY } from '../combos/styles'
import { ConfirmDialog, QueryState } from '../combos/ui'
import { useTitle } from '../components/useTitle'
import { CollectError } from '../reports/CollectError'
import { isGone, isOff, reportErrorMessage } from '../reports/messages'
import { keys, useReportSummary, useReports, type Filter, type Report } from '../reports/queries'
import { ReportCard } from '../reports/ReportCard'

const FILTERS: [Filter, string][] = [
  ['new', 'New'],
  ['done', 'Done'],
  ['all', 'All'],
]
const EMPTY: Record<Filter, string> = { new: 'No new reports.', done: 'No done reports.', all: 'No reports.' }

/** Bug reports from the website, collected from the inbox: read them, mark them done, delete
 * them. */
export function ReportsPage() {
  useTitle('Reports')
  const api = useApi()
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<Filter>('new')
  const summary = useReportSummary()
  const reports = useReports(filter)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Report | null>(null)
  const status = useRef<HTMLParagraphElement>(null)

  /** Runs an action, says what came of it, and loads the list and the counts again. */
  async function act(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    setMessage('')
    setFailure(null)
    try {
      await action()
      setMessage(done)
      // The report's own buttons may be gone with it.
      status.current?.focus()
    } catch (error) {
      if (!isOff(error)) setFailure(reportErrorMessage(error))
      // Both mean the page is out of date.
      if (!isGone(error) && !isOff(error)) return
    } finally {
      setBusy(false)
      setDeleting(null)
    }
    await queryClient.invalidateQueries({ queryKey: keys.all })
  }

  const mark = (report: Report, done: boolean) =>
    act(
      () =>
        api.request('patch', '/admin/reports/{report_id}', {
          params: { path: { report_id: report.id } },
          body: { done },
        }),
      done ? 'Marked done.' : 'Marked new.',
    )
  const remove = (report: Report) =>
    act(
      () => api.request('delete', '/admin/reports/{report_id}', { params: { path: { report_id: report.id } } }),
      'Deleted.',
    )
  const collect = () => act(() => api.request('post', '/admin/reports/collect'), '')

  const shown = reports.data?.pages.flatMap((page) => page.reports)
  return (
    <section>
      <h1 className="text-2xl font-semibold">Reports</h1>
      <p className="mt-2 text-white/70">Bug reports sent from the website.</p>

      {summary.data ? (
        <div className="mt-4">
          {summary.data.collecting ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>
                {summary.data.last_collected_at
                  ? `Last collected ${new Date(summary.data.last_collected_at).toLocaleString()}.`
                  : 'Nothing collected yet.'}
              </span>
              <button type="button" className={SECONDARY} disabled={busy} onClick={() => void collect()}>
                Collect now
              </button>
            </div>
          ) : (
            <p className="rounded-md bg-white/5 px-3 py-2 text-sm">
              Collecting is off. Set INBOX_URL and INBOX_TOKEN in api/.env and restart the API.
            </p>
          )}
          <CollectError summary={summary.data} />
          {summary.data.unreadable > 0 && (
            <p className="mt-3 rounded-md bg-white/5 px-3 py-2 text-sm">
              {summary.data.unreadable} {summary.data.unreadable === 1 ? 'report' : 'reports'} in the inbox can't be
              read by this version of the API. They stay there for up to 90 days.
            </p>
          )}
        </div>
      ) : (
        <QueryState error={summary.error} onRetry={() => void summary.refetch()} />
      )}

      <div role="group" aria-label="Show" className="mt-6 flex gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            className={`${SECONDARY} aria-pressed:border-accent aria-pressed:text-accent`}
            onClick={() => {
              setFilter(value)
              setMessage('')
              setFailure(null)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p ref={status} role="status" tabIndex={-1} className="mt-3 min-h-5 text-sm text-accent focus:outline-none">
        {message}
      </p>
      {failure && (
        <p role="alert" className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm">
          {failure}
        </p>
      )}

      {shown ? (
        shown.length ? (
          <ul className="mt-3 grid max-w-3xl gap-4">
            {shown.map((report) => (
              <li key={report.id}>
                <ReportCard
                  report={report}
                  busy={busy}
                  onDone={(done) => void mark(report, done)}
                  onDelete={() => setDeleting(report)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-white/60">{EMPTY[filter]}</p>
        )
      ) : reports.error ? (
        <QueryState error={reports.error} onRetry={() => void reports.refetch()} />
      ) : (
        <p className="mt-3 text-white/60">Loading…</p>
      )}
      {reports.hasNextPage && (
        <button
          type="button"
          className={`${SECONDARY} mt-4`}
          disabled={reports.isFetchingNextPage}
          onClick={() => void reports.fetchNextPage()}
        >
          Show older
        </button>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this report?"
          confirmLabel="Delete"
          busy={busy}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
        >
          It can't be brought back here. Copies stay in the database backups for up to 12 months.
        </ConfirmDialog>
      )}
    </section>
  )
}
