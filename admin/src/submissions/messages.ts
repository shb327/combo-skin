import { ApiError, errorMessage } from '../api/errors'
import type { components } from '../api/schema'
import type { Summary } from './queries'

export type CollectError = NonNullable<Summary['last_error'] | components['schemas']['Stats']['last_error']>

/** Why the last try to collect failed. */
export const COLLECT_ERRORS: Record<CollectError, string> = {
  unreachable: "The inbox didn't answer.",
  refused: 'The inbox refused the token. Set the same one in Cloudflare and in api/.env.',
  bad_answer: 'The inbox answered something unexpected.',
  not_saved: "What was collected couldn't be saved in the database.",
  not_counting: "The inbox doesn't count yet. Deploy it again with the inbox command (deploy/README.md).",
}

/** The last try failed. Nothing is wrong while collecting is off. */
export const collectingFails = (summary: Summary | undefined) =>
  summary !== undefined && summary.collecting && summary.last_error !== null

const GONE: Record<string, string> = {
  report_not_found: 'This report was already deleted.',
  suggestion_not_found: 'This message was already deleted.',
}

export const isGone = (failure: unknown) => failure instanceof ApiError && (failure.code ?? '') in GONE

/** The API was restarted without its inbox since the page loaded; the page then says so. */
export const isOff = (failure: unknown) => failure instanceof ApiError && failure.code === 'collecting_off'

export const submissionErrorMessage = (failure: unknown) =>
  (failure instanceof ApiError && GONE[failure.code ?? '']) || errorMessage(failure)

export const when = (value: string) => new Date(value).toLocaleString()
