import { Fragment, useState } from 'react'
import { useApi } from '../api/useApi'
import { SECONDARY } from '../combos/styles'
import { ConfirmDialog, QueryState } from '../combos/ui'
import { useTitle } from '../components/useTitle'
import { Collecting } from '../submissions/Collecting'
import { Filters } from '../submissions/Filters'
import { isNew, keyOf } from '../submissions/pair'
import { useSuggestions, type Message, type Pair, type SuggestionFilter } from '../submissions/queries'
import { SuggestionDetail } from '../submissions/SuggestionDetail'
import { SuggestionEntry } from '../submissions/SuggestionEntry'
import { useActions } from '../submissions/useActions'

const FILTERS = [
  ['new', 'New'],
  ['resolved', 'Resolved'],
  ['all', 'All'],
] as const
const EMPTY: Record<SuggestionFilter, string> = {
  new: 'No new suggestions.',
  resolved: 'No resolved suggestions.',
  all: 'No suggestions.',
}
const FIRST = { key: '', place: 0 }

/** Combos suggested from the website, collected from the inbox: one entry for each pair, with the
 * open one beside the list. The owner adds combos on the pages for it, and resolves pairs here. */
export function SuggestionsPage() {
  useTitle('Suggestions')
  const api = useApi()
  const [filter, setFilter] = useState<SuggestionFilter>('new')
  const suggestions = useSuggestions(filter)
  const actions = useActions()
  const { act, busy } = actions
  const [chosen, setChosen] = useState(FIRST)
  const [deleting, setDeleting] = useState<Message | null>(null)

  const pairs = suggestions.data?.pages.flatMap((page) => page.pairs)
  // The chosen pair or, once it's gone from the list, the one that took its place.
  const found = pairs?.findIndex((pair) => keyOf(pair) === chosen.key) ?? -1
  const open = found >= 0 ? found : Math.min(chosen.place, (pairs?.length ?? 1) - 1)

  function resolve(pair: Pair) {
    const resolved = isNew(pair)
    const ids = pair.messages.filter((one) => (one.resolved_at === null) === resolved).map((one) => one.id)
    if (pairs) setChosen({ key: keyOf(pairs[open]), place: open })
    return act(
      () => api.request('post', '/admin/suggestions/resolve', { body: { ids, resolved } }),
      resolved ? 'Resolved.' : 'Marked new.',
    )
  }
  function remove(message: Message) {
    setDeleting(null)
    if (pairs) setChosen({ key: keyOf(pairs[open]), place: open })
    return act(
      () =>
        api.request('delete', '/admin/suggestions/{suggestion_id}', {
          params: { path: { suggestion_id: message.id } },
        }),
      'Deleted.',
    )
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold">Suggestions</h1>
      <p className="mt-2 text-white/70">Combos suggested from the website.</p>
      <Collecting busy={busy} onCollect={() => void actions.collect()} />
      <Filters
        filters={FILTERS}
        shown={filter}
        onShow={(next) => {
          setFilter(next)
          setChosen(FIRST)
        }}
        actions={actions}
      />

      {pairs ? (
        pairs.length ? (
          // From 1024 px the open pair is a column of its own, as high as the list or higher: the
          // last row takes what is left. Below, it follows its entry.
          <ul
            aria-label="Suggested pairs"
            className="mt-3 grid overflow-clip rounded-lg border border-white/10 lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[27.5rem_minmax(0,1fr)]"
            style={{ gridTemplateRows: `repeat(${pairs.length}, auto) 1fr` }}
          >
            {pairs.map((pair, i) => (
              <Fragment key={keyOf(pair)}>
                <li className="min-w-0 lg:col-start-1">
                  <SuggestionEntry
                    pair={pair}
                    open={i === open}
                    busy={busy}
                    onOpen={() => setChosen({ key: keyOf(pair), place: i })}
                    onResolve={() => void resolve(pair)}
                  />
                </li>
                {i === open && (
                  <li className="min-w-0 lg:col-start-2 lg:row-start-1 lg:-row-end-1 lg:border-l lg:border-white/10">
                    <div className="lg:sticky lg:top-0">
                      <SuggestionDetail pair={pair} busy={busy} onDelete={setDeleting} />
                    </div>
                  </li>
                )}
              </Fragment>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-white/60">{EMPTY[filter]}</p>
        )
      ) : suggestions.error ? (
        <QueryState error={suggestions.error} onRetry={() => void suggestions.refetch()} />
      ) : (
        <p className="mt-3 text-white/60">Loading…</p>
      )}
      {suggestions.hasNextPage && (
        <button
          type="button"
          className={`${SECONDARY} mt-4`}
          disabled={suggestions.isFetchingNextPage}
          onClick={() => void suggestions.fetchNextPage()}
        >
          Show older
        </button>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this message?"
          confirmLabel="Delete"
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
        >
          It can't be brought back here. Copies stay in the database backups for up to 12 months.
        </ConfirmDialog>
      )}
    </section>
  )
}
