import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useApi } from '../api/useApi'
import { isGone, isOff, submissionErrorMessage } from './messages'
import { keys } from './queries'

/** The actions of a page of submissions: one at a time, with what came of the last. */
export function useActions() {
  const api = useApi()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState<string | null>(null)

  function clear() {
    setMessage('')
    setFailure(null)
  }

  /** Runs an action, says what came of it, and loads the lists and the counts again. */
  async function act(action: () => Promise<unknown>, done: string) {
    setBusy(true)
    clear()
    try {
      await action()
      setMessage(done)
    } catch (error) {
      if (!isOff(error)) setFailure(submissionErrorMessage(error))
      // Both mean the page is out of date.
      if (!isGone(error) && !isOff(error)) return
    } finally {
      setBusy(false)
    }
    await queryClient.invalidateQueries({ queryKey: keys.all })
  }

  const collect = () => act(() => api.request('post', '/admin/submissions/collect'), '')

  return { act, busy, clear, collect, failure, message }
}

export type Actions = ReturnType<typeof useActions>
