/** Why a form wasn't taken, at its top. */
import type { SubmitFailure } from '@/api/client'
import { CONTACT_EMAIL } from '@/contact'
import { FormError, LINK } from './fields'

export function Failure({
  reason,
  what,
  kept,
}: {
  reason: SubmitFailure
  /** What the form sends: "report". */
  what: string
  /** What the visitor did that stays: "typed". */
  kept: string
}) {
  const address = (
    <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
      {CONTACT_EMAIL}
    </a>
  )
  switch (reason) {
    case 'visitor_limit':
      return (
        <FormError>
          You've sent several {what}s in the last hour. Try again later, or email {address}.
        </FormError>
      )
    case 'closed':
      return (
        <FormError>
          We can't take your {what} here right now. Please email it to {address}.
        </FormError>
      )
    default:
      return (
        <FormError>
          Your {what} wasn't sent. Check your connection and try again. Nothing you {kept} is lost.
        </FormError>
      )
  }
}
