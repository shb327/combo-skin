import { Link } from 'react-router'
import { finishPath } from '../combos/paths'
import { Picture } from '../combos/Picture'
import type { Kind } from '../combos/queries'
import { LINK } from '../combos/styles'
import { StatusBadge } from '../combos/ui'
import { when } from './messages'
import { nameOf } from './pair'
import type { Message, Pair, SuggestedFinish } from './queries'

function Side({ kind, finish }: { kind: Kind; finish: SuggestedFinish }) {
  const { item, type_slug, finish_slug } = finish
  return (
    <div className="flex min-w-0 items-center gap-4 rounded-lg bg-white/5 p-4">
      <Picture url={item?.image_url} fallback={item?.fallback_image_url} size="lg" />
      <div className="min-w-0 wrap-anywhere">
        <p className="text-sm text-white/50">{kind === 'glove' ? 'Gloves' : 'Knife'}</p>
        {item ? (
          <Link to={finishPath(kind, type_slug, finish_slug)} className={`${LINK} font-semibold`}>
            <span className="block">{item.type_name}</span> <span className="block">{item.display_name}</span>
          </Link>
        ) : (
          <p className="font-semibold">{`${type_slug} / ${finish_slug}`}</p>
        )}
        {!item && <p className="mt-1 text-sm text-white/70">Not in the catalog</p>}
        {item && !item.active && <p className="mt-1 text-sm text-white/70">No longer in the game</p>}
      </div>
    </div>
  )
}

/** One message. What a visitor wrote is shown as plain text, with no link made from it, and in a
 * <bdi>, so its writing direction stays inside it. */
function Written({ message, busy, onDelete }: { message: Message; busy: boolean; onDelete(): void }) {
  return (
    <li className="border-l-2 border-white/15 pl-4">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/50">
        <time dateTime={message.received_at}>{when(message.received_at)}</time>
        {message.resolved_at && <span>Resolved {new Date(message.resolved_at).toLocaleDateString()}</span>}
        <button
          type="button"
          className="underline underline-offset-2 hover:text-white disabled:opacity-50"
          disabled={busy}
          onClick={onDelete}
        >
          Delete
        </button>
      </p>
      <p className={`mt-1 ${message.description === null ? 'text-white/50' : ''}`}>
        {message.description === null ? (
          'No description'
        ) : (
          <bdi data-text data-written className="whitespace-pre-wrap wrap-anywhere">
            {message.description}
          </bdi>
        )}
      </p>
      <p className={`mt-1 text-sm wrap-anywhere ${message.contact === null ? 'text-white/50' : 'text-white/70'}`}>
        {message.contact === null ? 'No contact' : <bdi data-written>{message.contact}</bdi>}
      </p>
    </li>
  )
}

/** The open pair: both finishes, whether the owner has it, and everything written about it. It
 * leads to the pages combos are added on, and adds none itself. */
export function SuggestionDetail({
  pair,
  busy,
  onDelete,
}: {
  pair: Pair
  busy: boolean
  onDelete(message: Message): void
}) {
  const { combo, count, messages } = pair
  return (
    <article aria-label={`${nameOf(pair.gloves)} with ${nameOf(pair.knife)}`} className="space-y-6 p-4 xl:p-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Side kind="glove" finish={pair.gloves} />
        <Side kind="knife" finish={pair.knife} />
      </div>
      {combo && (
        <p className="flex flex-wrap items-center gap-2 rounded-md bg-white/5 px-3 py-2 text-sm">
          <span>You already have this combo.</span> <StatusBadge status={combo.status} />{' '}
          <span className="text-white/70">Rating {combo.rating.toFixed(2)}</span>
          <Link to={`/combos/${combo.id}`} state={{ from: '/suggestions' }} className={`${LINK} ml-auto`}>
            Open it
          </Link>
        </p>
      )}
      <ul aria-label="Messages" className="space-y-4">
        {messages.map((message) => (
          <Written key={message.id} message={message} busy={busy} onDelete={() => onDelete(message)} />
        ))}
      </ul>
      {count > messages.length && (
        <p className="text-sm text-white/70">
          {`The ${messages.length} newest of ${count} messages.`}
        </p>
      )}
    </article>
  )
}
