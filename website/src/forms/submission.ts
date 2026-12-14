/** What a visitor is writing in a form, and how sending it goes. Kept for the visit, outside the
 * page's components: closing the form, or opening another page of the site, loses nothing. Never
 * kept in the browser's storage. */
import { useSyncExternalStore } from 'react'
import { SubmitError, type SubmitFailure } from '@/api/client'

// The inbox's limits (deploy/inbox/src/kinds.js).
export const MAX_DESCRIPTION = 4000
export const MAX_CONTACT = 200

/** Something to read in it, not only spaces and invisible characters, as the inbox has it. */
export const hasText = (text: string) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)

interface State<Draft> {
  draft: Draft
  phase: 'writing' | 'sending' | 'sent'
  /** Why the last try failed; null once another starts. */
  failure: SubmitFailure | null
}

export interface Submission<Draft> {
  use(): State<Draft>
  write(change: Partial<Draft>): void
  /** Sends the draft once with `deliver`, whatever asks again meanwhile. */
  send(deliver: (id: string, draft: Draft) => Promise<void>): Promise<void>
  /** The form was closed: a report that was sent makes way for a new one. */
  close(): void
  /** Back to the start, for tests. */
  reset(): void
}

/** `isEmpty` says whether a draft holds nothing worth keeping. */
export function createSubmission<Draft extends object>(
  empty: Draft,
  isEmpty: (draft: Draft) => boolean,
): Submission<Draft> {
  const start: State<Draft> = { draft: empty, phase: 'writing', failure: null }
  let state = start
  // The draft's own id. Sending the same draft again after a lost answer repeats the id, and the
  // inbox stores it once; a changed draft is another report.
  let id: string | null = null
  const listeners = new Set<() => void>()

  const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault()

  function set(change: Partial<State<Draft>>) {
    state = { ...state, ...change }
    if (isEmpty(state.draft)) window.removeEventListener('beforeunload', askBeforeLeaving)
    else window.addEventListener('beforeunload', askBeforeLeaving)
    for (const listener of listeners) listener()
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return {
    use: () =>
      useSyncExternalStore(
        subscribe,
        () => state,
        () => start,
      ),
    write(change) {
      if (state.phase === 'sending') return
      id = null
      set({ draft: { ...state.draft, ...change } })
    },
    async send(deliver) {
      if (state.phase !== 'writing') return
      set({ phase: 'sending', failure: null })
      try {
        id ??= crypto.randomUUID()
        await deliver(id, state.draft)
      } catch (error) {
        set({ phase: 'writing', failure: error instanceof SubmitError ? error.reason : 'not_sent' })
        return
      }
      id = null
      set({ phase: 'sent', draft: empty })
    },
    close() {
      if (state.phase === 'sent') set(start)
    },
    reset() {
      id = null
      set(start)
    },
  }
}
