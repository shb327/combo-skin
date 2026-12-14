import { useEffect, useRef } from 'react'
import { SECONDARY } from '../combos/styles'
import type { Actions } from './useActions'

/** Which submissions to show, and under it what came of the last action. */
export function Filters<Filter extends string>({
  filters,
  shown,
  onShow,
  actions,
}: {
  filters: readonly (readonly [Filter, string])[]
  shown: Filter
  onShow(filter: Filter): void
  actions: Actions
}) {
  const { failure, message } = actions
  const status = useRef<HTMLParagraphElement>(null)
  // The button that was pressed may be gone.
  useEffect(() => {
    if (message) status.current?.focus()
  }, [message])
  return (
    <>
      <div role="group" aria-label="Show" className="mt-6 flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={shown === value}
            className={`${SECONDARY} aria-pressed:border-accent aria-pressed:text-accent`}
            onClick={() => {
              onShow(value)
              actions.clear()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <p
        ref={status}
        role="status"
        tabIndex={-1}
        className="mt-3 min-h-5 text-sm text-accent focus:outline-none"
      >
        {message}
      </p>
      {failure && (
        <p role="alert" className="mt-3 rounded-md bg-red-500/10 px-3 py-2 text-sm">
          {failure}
        </p>
      )}
    </>
  )
}
