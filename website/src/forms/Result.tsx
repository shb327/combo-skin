/** What a form says once it's sent, in its place, with Done to close it. */
import { useEffect, useRef, type ReactNode } from 'react'
import { FiCheck } from 'react-icons/fi'
import { PRIMARY } from './fields'

export function Result({
  phase,
  title,
  children,
  onDone,
}: {
  phase: 'writing' | 'sending' | 'sent'
  title: string
  children: ReactNode
  onDone(byKeyboard: boolean): void
}) {
  const done = useRef<HTMLButtonElement>(null)
  const sent = phase === 'sent'

  useEffect(() => {
    if (sent) done.current?.focus({ preventScroll: true })
  }, [sent])

  return (
    <div className={sent ? 'flex-1 flex flex-col items-center justify-center text-center px-6 pb-24 md:pt-4 md:pb-14' : 'contents'}>
      {/* Always there, so a screen reader hears it change. */}
      <div role="status" className={sent ? 'flex flex-col items-center' : 'sr-only'}>
        {phase === 'sending' && 'Sending…'}
        {sent && (
          <>
            <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-accent/10 text-accent">
              <FiCheck className="size-8" />
            </span>
            <p className="mt-6 text-2xl font-semibold text-white">{title}</p>
            <p className="mt-2 max-w-[380px] text-white/70">{children}</p>
          </>
        )}
      </div>
      {sent && (
        <button ref={done} type="button" onClick={(event) => onDone(event.detail === 0)} className={`${PRIMARY} mt-8`}>
          Done
        </button>
      )}
    </div>
  )
}
