import { Picture } from '../combos/Picture'
import { SECONDARY } from '../combos/styles'
import { isNew, nameOf } from './pair'
import type { Pair, SuggestedFinish } from './queries'

const PictureOf = ({ finish }: { finish: SuggestedFinish }) => (
  <Picture url={finish.item?.image_url} fallback={finish.item?.fallback_image_url} size="sm" />
)

/** One pair of the list: opens it, and resolves it. */
export function SuggestionEntry({
  pair,
  open,
  busy,
  onOpen,
  onResolve,
}: {
  pair: Pair
  open: boolean
  busy: boolean
  onOpen(): void
  /** Resolves what is new of it or, when nothing is, marks it new again. */
  onResolve(): void
}) {
  const facts = [
    new Date(pair.newest.received_at).toLocaleDateString(),
    pair.count > 1 && `${pair.count} times`,
    pair.combo && 'you have it',
    !isNew(pair) && 'resolved',
  ].filter(Boolean)
  return (
    <div
      className={`flex items-center gap-3 border-l-2 pr-3 ${open ? 'border-accent bg-white/8' : 'border-transparent hover:bg-white/5'}`}
    >
      <button
        type="button"
        aria-current={open || undefined}
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left"
        onClick={onOpen}
      >
        <PictureOf finish={pair.gloves} />
        <PictureOf finish={pair.knife} />
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-semibold">{nameOf(pair.gloves)}</span>{' '}
          <span className="block truncate font-semibold">{nameOf(pair.knife)}</span>{' '}
          <span className="mt-1 block text-xs text-white/50">{facts.join(' · ')}</span>
        </span>
      </button>
      <button type="button" className={SECONDARY} disabled={busy} onClick={onResolve}>
        {isNew(pair) ? 'Resolve' : 'Mark new'}
      </button>
    </div>
  )
}
