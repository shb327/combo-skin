/** The parts the site's forms share. Focus shows as the hover's look, as on every control of the
 * site (index.css), with a brighter edge while typing. */
import { useEffect, useRef, type ReactNode } from 'react'
import { FiAlertCircle } from 'react-icons/fi'

export const FIELD =
  'scroll-my-6 w-full rounded-lg bg-white/6 border border-white/10 px-4 text-white placeholder-white/40 outline-none transition-colors ' +
  'hover:bg-white/10 focus:bg-white/10 focus:border-white/40 aria-invalid:border-problem read-only:opacity-60'

const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-lg cursor-pointer transition-colors'
export const PRIMARY =
  `${BUTTON} px-6 bg-accent text-black font-semibold hover:bg-accent/85 focus-visible:bg-accent/85 ` +
  'aria-disabled:opacity-60 aria-disabled:cursor-default'
const SECONDARY = `${BUTTON} px-4 text-white/80 hover:text-white focus-visible:text-white`
export const LINK =
  'text-white/80 underline underline-offset-2 transition-colors hover:text-white focus-visible:text-white'

export function Label({ htmlFor, optional = false, children }: { htmlFor: string; optional?: boolean; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block mb-2 text-sm font-medium text-white">
      {children}
      {optional && <span className="font-normal text-white/50"> (optional)</span>}
    </label>
  )
}

/** What is wrong with the field above it, which names it with `aria-describedby`. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-2 flex items-center gap-1.5 text-sm text-problem">
      <FiAlertCircle aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </p>
  )
}

/** Why nothing was sent, at the top of a form. Brought into view: on a phone the button that sends
 * can be a scroll away. */
export function FormError({ children }: { children: ReactNode }) {
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => line.current?.scrollIntoView?.({ block: 'nearest' }), [])
  return (
    <p ref={line} role="alert" className="scroll-mt-20 mb-6 flex items-start gap-3 rounded-lg bg-problem/10 px-4 py-3 text-sm text-white">
      <FiAlertCircle aria-hidden="true" className="size-5 shrink-0 text-problem" />
      <span>{children}</span>
    </p>
  )
}

/** A form's last row: Cancel from 768 px wide, and the button that sends. */
export function Actions({
  send,
  sending,
  onCancel,
}: {
  /** What the button says until it's pressed. */
  send: string
  sending: boolean
  onCancel(byKeyboard: boolean): void
}) {
  return (
    <div className="mt-auto pt-8 flex gap-2 md:justify-end">
      <button type="button" onClick={(event) => onCancel(event.detail === 0)} className={`${SECONDARY} max-md:hidden`}>
        Cancel
      </button>
      <button type="submit" aria-disabled={sending || undefined} className={`${PRIMARY} max-md:flex-1`}>
        {sending ? 'Sending…' : send}
      </button>
    </div>
  )
}

/** A field people never see or reach, which programs that fill in every field give away. */
export function Trap({ value, onChange }: { value: string; onChange(value: string): void }) {
  return (
    <div aria-hidden="true" className="sr-only">
      <label>
        Topic
        <input name="topic" tabIndex={-1} autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
    </div>
  )
}
