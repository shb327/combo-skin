/** Report a Bug (spec 038): a description and an optional contact, sent to the inbox Worker at
 * the site's own address with the browser's sizes. */
import { useId, useRef, useState, type FormEvent } from 'react'
import type { SubmitFailure } from '@/api/client'
import { useApi } from '@/api/useApi'
import { CONTACT_EMAIL } from '@/contact'
import { Actions, FIELD, FieldError, FormError, LINK, Label, Trap } from '@/forms/fields'
import { FormWindow } from '@/forms/FormWindow'
import { Result } from '@/forms/Result'
import { MAX_CONTACT, MAX_DESCRIPTION, hasText } from '@/forms/submission'
import { bugReport, type BugDraft } from './bugReport'

function sizes() {
  const { screen, innerWidth, innerHeight, devicePixelRatio } = window
  const scale = Math.round(devicePixelRatio * 100) / 100
  return {
    screen: {
      width: Math.round(screen.width),
      height: Math.round(screen.height),
      ...(scale <= 10 ? { scale } : {}),
    },
    window: { width: Math.round(innerWidth), height: Math.round(innerHeight) },
  }
}

const body = ({ description, contact, topic }: BugDraft) => ({
  description: description.trim(),
  contact: contact.trim(),
  topic,
  ...sizes(),
})

function Failure({ reason }: { reason: SubmitFailure }) {
  const address = (
    <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
      {CONTACT_EMAIL}
    </a>
  )
  switch (reason) {
    case 'visitor_limit':
      return <FormError>You've sent several reports in the last hour. Try again later, or email {address}.</FormError>
    case 'closed':
      return <FormError>We can't take your report here right now. Please email it to {address}.</FormError>
    default:
      return (
        <FormError>
          Your report wasn't sent. Check your connection and try again. Nothing you typed is lost.
        </FormError>
      )
  }
}

export function ReportBug({ onClose }: { onClose(byKeyboard: boolean): void }) {
  const api = useApi()
  const { draft, phase, failure } = bugReport.use()
  const [missing, setMissing] = useState(false)
  const description = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const sending = phase === 'sending'
  const sent = phase === 'sent'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    if (!hasText(draft.description)) {
      setMissing(true)
      description.current?.focus()
      return
    }
    void bugReport.send((id, draft) => api.submit('bug', { id, ...body(draft) }))
  }
  const close = (byKeyboard: boolean) => {
    bugReport.close()
    onClose(byKeyboard)
  }

  return (
    <FormWindow title="Report a Bug" titleHidden={sent} firstField={description} onClose={close}>
      <Result phase={phase} title="Thanks, your report is in" onDone={close}>
        We read every one. If you left a contact, we may write to you about it.
      </Result>
      {!sent && (
        <form noValidate onSubmit={submit} className="relative flex-1 flex flex-col px-4 pt-4 pb-6 md:px-8 md:pb-8">
          {failure && <Failure reason={failure} />}
          <Label htmlFor={`${id}-description`}>What went wrong?</Label>
          <textarea
            ref={description}
            id={`${id}-description`}
            name="description"
            required
            maxLength={MAX_DESCRIPTION}
            placeholder="What you did, and what happened"
            value={draft.description}
            readOnly={sending}
            aria-invalid={missing || undefined}
            aria-describedby={missing ? `${id}-missing` : undefined}
            onChange={(event) => {
              if (hasText(event.target.value)) setMissing(false)
              bugReport.write({ description: event.target.value })
            }}
            className={`${FIELD} text-base h-40 shrink-0 resize-none py-3`}
          />
          {missing && <FieldError id={`${id}-missing`}>Tell us what went wrong.</FieldError>}
          <div className="mt-5">
            <Label htmlFor={`${id}-contact`} optional>
              Contact
            </Label>
            <input
              id={`${id}-contact`}
              name="contact"
              type="text"
              maxLength={MAX_CONTACT}
              autoComplete="off"
              autoCapitalize="none"
              placeholder="Email or Discord, if you'd like an answer"
              value={draft.contact}
              readOnly={sending}
              onChange={(event) => bugReport.write({ contact: event.target.value })}
              className={`${FIELD} text-base h-12`}
            />
          </div>
          <Trap value={draft.topic} onChange={(topic) => bugReport.write({ topic })} />
          <Actions send={failure ? 'Try again' : 'Send report'} sending={sending} onCancel={close} />
        </form>
      )}
    </FormWindow>
  )
}
