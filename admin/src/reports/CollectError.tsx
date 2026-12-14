import { COLLECT_ERRORS } from './messages'
import type { Summary } from './queries'

/** Why the last try to collect reports failed; nothing when it worked or collecting is off. */
export function CollectError({ summary }: { summary: Summary }) {
  if (!summary.collecting || summary.last_error === null) return null
  return (
    <p role="alert" className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm">
      The last try to collect reports failed. {COLLECT_ERRORS[summary.last_error]}
    </p>
  )
}
