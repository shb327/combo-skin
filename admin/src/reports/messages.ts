import { ApiError, errorMessage } from '../api/errors'
import type { Summary } from './queries'

/** Why the last try to collect reports failed. */
export const COLLECT_ERRORS: Record<NonNullable<Summary['last_error']>, string> = {
  unreachable: "The inbox didn't answer.",
  refused: 'The inbox refused the token. Set the same one in Cloudflare and in api/.env.',
  bad_answer: 'The inbox answered something unexpected.',
  not_saved: "The reports couldn't be saved in the database.",
}

/** "3 new reports.", "No new reports." */
export const newReports = (count: number) =>
  count === 0 ? 'No new reports.' : `${count} new ${count === 1 ? 'report' : 'reports'}.`

export const isGone = (failure: unknown) => failure instanceof ApiError && failure.code === 'report_not_found'

/** The API was restarted without its inbox since the page loaded; the page then says so. */
export const isOff = (failure: unknown) => failure instanceof ApiError && failure.code === 'collecting_off'

export const reportErrorMessage = (failure: unknown) =>
  isGone(failure) ? 'This report was already deleted.' : errorMessage(failure)
