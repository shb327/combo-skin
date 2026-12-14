import { SECONDARY } from '../combos/styles'
import { QueryState } from '../combos/ui'
import { COLLECT_ERRORS, collectingFails, when } from './messages'
import { useSubmissionSummary } from './queries'

/** When submissions were last collected, Collect now, and what is wrong with collecting, if
 * anything. The same on both pages: one round collects both kinds. */
export function Collecting({ busy, onCollect }: { busy: boolean; onCollect(): void }) {
  const summary = useSubmissionSummary()
  if (!summary.data) return <QueryState error={summary.error} onRetry={() => void summary.refetch()} />
  const { collecting, last_collected_at, last_error, unreadable } = summary.data
  return (
    <div className="mt-4">
      {collecting ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>{last_collected_at ? `Last collected ${when(last_collected_at)}.` : 'Nothing collected yet.'}</span>
          <button type="button" className={SECONDARY} disabled={busy} onClick={onCollect}>
            Collect now
          </button>
        </div>
      ) : (
        <p className="rounded-md bg-white/5 px-3 py-2 text-sm">
          Collecting is off. Set INBOX_URL and INBOX_TOKEN in api/.env and restart the API.
        </p>
      )}
      {last_error !== null && collectingFails(summary.data) && (
        <p role="alert" className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm">
          The last try to collect failed. {COLLECT_ERRORS[last_error]}
        </p>
      )}
      {unreadable > 0 && (
        <p className="mt-3 rounded-md bg-white/5 px-3 py-2 text-sm">
          {unreadable} {unreadable === 1 ? 'item' : 'items'} in the inbox can't be read by this version of the API.
          Each stays there for up to 90 days.
        </p>
      )}
    </div>
  )
}
