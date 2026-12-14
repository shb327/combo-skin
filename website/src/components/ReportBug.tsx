/** Report a Bug (spec 038): a description and an optional contact, sent to the inbox Worker at
 * the site's own address with the browser's sizes. */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { FiCheck } from 'react-icons/fi'
import type { SubmitFailure } from '@/api/client'
import { useApi } from '@/api/useApi'
import { CONTACT_EMAIL } from '@/contact'
import { FIELD, FieldError, FormError, LINK, Label, PRIMARY, SECONDARY, Trap } from '@/forms/fields'
import { FormWindow } from '@/forms/FormWindow'
import { bugReport, type BugDraft } from './bugReport'

// The inbox's limits (deploy/inbox/src/kinds.js).
const MAX_DESCRIPTION = 4000
const MAX_CONTACT = 200

/** Something to read in it, not only spaces and invisible characters, as the inbox has it. */
const hasText = (text: string) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)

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
  const done = useRef<HTMLButtonElement>(null)
  const id = useId()
  const sending = phase === 'sending'
  const sent = phase === 'sent'

  useEffect(() => {
    if (sent) done.current?.focus({ preventScroll: true })
  }, [sent])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    if (!hasText(draft.description)) {
      setMissing(true)
      description.current?.focus()
      return
    }
    void bugReport.send(api, 'bug', body)
  }
  const close = (byKeyboard: boolean) => {
    bugReport.close()
    onClose(byKeyboard)
  }

  return (
    <FormWindow title="Report a Bug" titleHidden={sent} firstField={description} onClose={close}>
      <div className={sent ? 'flex-1 flex flex-col items-center justify-center text-center px-6 pb-24 md:pt-4 md:pb-14' : 'contents'}>
        {/* Always there, so a screen reader hears it change. */}
        <div role="status" className={sent ? 'flex flex-col items-center' : 'sr-only'}>
          {sending && 'Sending…'}
          {sent && (
            <>
              <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-accent/10 text-accent">
                <FiCheck className="size-8" />
              </span>
              <p className="mt-6 text-2xl font-semibold text-white">Thanks, your report is in</p>
              <p className="mt-2 max-w-[380px] text-white/70">
                We read every one. If you left a contact, we may write to you about it.
              </p>
            </>
          )}
        </div>
        {sent && (
          <button ref={done} type="button" onClick={(event) => close(event.detail === 0)} className={`${PRIMARY} mt-8`}>
            Done
          </button>
        )}
      </div>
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
          <p className="mt-auto pt-5 text-sm text-white/60">
            We also get your browser, operating system, and screen and window size. More in the{' '}
            <a href="/privacy" target="_blank" rel="noopener" className={LINK}>
              Privacy Policy
            </a>
            .
          </p>
          <div className="mt-6 flex gap-2 md:justify-end">
            <button type="button" onClick={(event) => close(event.detail === 0)} className={`${SECONDARY} max-md:hidden`}>
              Cancel
            </button>
            <button type="submit" aria-disabled={sending || undefined} className={`${PRIMARY} max-md:flex-1`}>
              {sending ? 'Sending…' : failure ? 'Try again' : 'Send report'}
            </button>
          </div>
        </form>
      )}
    </FormWindow>
  )
}
