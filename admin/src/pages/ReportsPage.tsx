import { useState } from 'react'
import { useApi } from '../api/useApi'
import { SECONDARY } from '../combos/styles'
import { ConfirmDialog, QueryState } from '../combos/ui'
import { useTitle } from '../components/useTitle'
import { Collecting } from '../submissions/Collecting'
import { Filters } from '../submissions/Filters'
import { useReports, useSubmissionSummary, type Report, type ReportFilter, type ReportStatus } from '../submissions/queries'
import { ReportCard } from '../submissions/ReportCard'
import { useActions } from '../submissions/useActions'

const EMPTY: Record<ReportFilter, string> = {
  new: 'No new reports.',
  in_progress: 'No reports in progress.',
  done: 'No done reports.',
  all: 'No reports.',
}
const MARKED: Record<ReportStatus, string> = {
  new: 'Marked new.',
  in_progress: 'Marked in progress.',
  done: 'Marked done.',
}

/** Bug reports from the website, collected from the inbox: read them, say how far each is, delete
 * them. */
export function ReportsPage() {
  useTitle('Reports')
  const api = useApi()
  const [filter, setFilter] = useState<ReportFilter>('new')
  const started = useSubmissionSummary().data?.reports.in_progress ?? 0
  const reports = useReports(filter)
  const actions = useActions()
  const { act, busy } = actions
  const [deleting, setDeleting] = useState<Report | null>(null)

  const mark = (report: Report, status: ReportStatus) =>
    act(
      () =>
        api.request('patch', '/admin/reports/{report_id}', {
          params: { path: { report_id: report.id } },
          body: { status },
        }),
      MARKED[status],
    )
  const remove = (report: Report) => {
    setDeleting(null)
    return act(
      () => api.request('delete', '/admin/reports/{report_id}', { params: { path: { report_id: report.id } } }),
      'Deleted.',
    )
  }

  const filters: [ReportFilter, string][] = [
    ['new', 'New'],
    ['in_progress', started > 0 ? `In progress (${started})` : 'In progress'],
    ['done', 'Done'],
    ['all', 'All'],
  ]
  const shown = reports.data?.pages.flatMap((page) => page.reports)
  return (
    <section>
      <h1 className="text-2xl font-semibold">Reports</h1>
      <p className="mt-2 text-white/70">Bug reports sent from the website.</p>
      <Collecting busy={busy} onCollect={() => void actions.collect()} />
      <Filters<ReportFilter> filters={filters} shown={filter} onShow={setFilter} actions={actions} />

      {shown ? (
        shown.length ? (
          <ul className="mt-3 grid max-w-3xl gap-4">
            {shown.map((report) => (
              <li key={report.id}>
                <ReportCard
                  report={report}
                  busy={busy}
                  onMark={(status) => void mark(report, status)}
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
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
        >
          It can't be brought back here. Copies stay in the database backups for up to 12 months.
        </ConfirmDialog>
      )}
    </section>
  )
}
