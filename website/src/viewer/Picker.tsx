/** The playground's choices: "Gloves" and "Knife" above the window's controls, each with its float
 * and pattern beside it, toward the middle (`LookControls.tsx`), and the picker each opens over its
 * side of the view (most of the view's width from 768 px, the whole playground
 * on a phone): a search, the types to filter by, and a grid of finishes. Pictures load only as the grid scrolls to them. */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { copyUrl, pictureUrl } from '@/api/images'
import { CatalogImage } from '@/components/CatalogImage'
import { matcher } from '@/components/match'
import { kindOf, lookUp, pickName, samePick, typesOf, type Pair, type Pick } from './pair'

export type Side = keyof Pair

const LABELS: Record<Side, { button: string; title: string; search: string; close: string }> = {
  gloves: { button: 'Gloves', title: 'Choose gloves', search: 'Search gloves', close: 'Close gloves' },
  knife: { button: 'Knife', title: 'Choose a knife', search: 'Search knives', close: 'Close knives' },
}

// Focus shows as the hover's look, as on every button of the site (index.css).
const CHOOSER_BUTTON =
  'flex min-w-0 items-center gap-2 min-h-11 roomy:min-h-9 px-2 py-1 rounded-lg ' +
  'bg-white/10 text-white text-left hover:bg-white/20 focus-visible:bg-white/20 ' +
  'disabled:opacity-40 disabled:cursor-default cursor-pointer transition-colors'

const QUIET_BUTTON =
  'flex items-center justify-center min-h-11 min-w-11 roomy:min-h-9 roomy:min-w-9 rounded-lg text-white/70 ' +
  'hover:text-white hover:bg-white/10 focus-visible:text-white focus-visible:bg-white/10 cursor-pointer transition-colors'

function FinishPicture({ kind, pick, className }: { kind: 'gloves' | 'knives'; pick: Pick; className: string }) {
  const finish = lookUp(kind, pick)?.finish
  const src = copyUrl(finish?.image_key)
  const fallback = pictureUrl(finish?.image)
  if (!src && !fallback) return <span className={className} />
  return <CatalogImage src={src} fallback={fallback} loading="lazy" draggable={false} className={`${className} object-contain`} />
}

/** "Gloves" on the left and "Knife" on the right, each with its finish, and each item's float and
 * pattern beside it (`looks`), filling the width under the view. From
 * 1536 px wide they share one row, the controls toward the middle; below, each choice takes half
 * the row, with its controls under it. */
export function Chooser({
  pair,
  enabled,
  open,
  onOpen,
  looks,
}: {
  pair: Pair
  enabled: boolean
  open: Side | null
  onOpen(side: Side | null): void
  /** Each item's float and pattern (for a Vanilla knife, boxes saying it has none), given its
   * place in the row (`className`). */
  looks: Record<Side, (className: string) => ReactNode>
}) {
  const button = (side: Side, place: string) => {
    const name = pickName(kindOf(side), pair[side])
    const found = lookUp(kindOf(side), pair[side])
    return (
      <button
        type="button"
        data-chooser={side}
        aria-label={`${LABELS[side].button}: ${name}`}
        aria-expanded={open === side}
        disabled={!enabled}
        onClick={() => onOpen(open === side ? null : side)}
        className={`${CHOOSER_BUTTON} ${place}`}
      >
        {/* Not on a phone, where half the row leaves the name little room. */}
        <FinishPicture kind={kindOf(side)} pick={pair[side]} className="hidden roomy:block w-10 h-8 shrink-0" />
        {/* The type above the finish, so a phone's narrow button still shows the finish. */}
        <span className="flex flex-col min-w-0">
          <span className="text-xs text-white/60 truncate">{found?.type.name ?? LABELS[side].button}</span>
          <span className="text-sm truncate">{found?.finish.name ?? name}</span>
        </span>
      </button>
    )
  }
  // Below 1536 px: the two choices, then each one's controls under it. From 1536 px, one row.
  return (
    <div className="grid grid-cols-2 gap-2 mb-2 2xl:flex 2xl:items-center">
      {button('gloves', 'order-1 2xl:order-none 2xl:w-52 2xl:shrink-0')}
      {looks.gloves('order-3 2xl:order-none 2xl:flex-1 2xl:flex-nowrap')}
      {looks.knife('order-4 2xl:order-none 2xl:flex-1 2xl:flex-nowrap')}
      {button('knife', 'order-2 2xl:order-none 2xl:w-52 2xl:shrink-0')}
    </div>
  )
}

/** A side's picker. `cannotDraw` marks the finishes the viewer could not draw this visit. */
export function Picker({
  side,
  current,
  focusSearch,
  fills = false,
  cannotDraw,
  onChoose,
  onClose,
}: {
  side: Side
  /** What is chosen now, if anything. */
  current: Pick | null
  /** Put the focus in the search on opening; not on touch-first devices, where it would bring
   * up the on-screen keyboard over the grid. */
  focusSearch: boolean
  /** It takes the whole of its box, a form's window, instead of its side of the view. */
  fills?: boolean
  cannotDraw(pick: Pick): boolean
  onChoose(pick: Pick): void
  onClose(): void
}) {
  const kind = kindOf(side)
  const types = typesOf(kind)
  const labels = LABELS[side]
  const [query, setQuery] = useState('')
  // The current type's finishes first; typing searches every type.
  const [filter, setFilter] = useState<string | null>(current?.type ?? null)
  const panel = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const chips = useRef<HTMLDivElement>(null)
  const latestClose = useRef(onClose)
  useEffect(() => {
    latestClose.current = onClose
  })

  // Without moving the page: the picker is in sight, whatever part of the view is.
  useEffect(() => {
    ;(focusSearch ? search.current : panel.current)?.focus({ preventScroll: true })
  }, [focusSearch])

  // The current type's filter is in sight when the picker opens.
  useEffect(() => {
    const row = chips.current
    const chosen = row?.querySelector('[aria-pressed="true"]')
    if (!row || !chosen) return
    // As far from the edge as the first type is.
    const inset = parseFloat(getComputedStyle(row).paddingLeft) || 0
    row.scrollLeft += chosen.getBoundingClientRect().left - row.getBoundingClientRect().left - inset
  }, [])

  // A press anywhere else in the window closes it; the choice buttons toggle it themselves.
  useEffect(() => {
    if (fills) return
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (!target || panel.current?.contains(target) || target.closest?.('[data-chooser]')) return
      latestClose.current()
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [fills])

  const matches = matcher(query)
  const shown = types
    .filter((type) => query.trim() !== '' || filter === null || type.id === filter)
    .flatMap((type) =>
      type.finishes.map((finish) => ({
        pick: { type: type.id, finish: finish.id },
        typeName: type.name,
        finishName: finish.name,
        name: `${type.name} | ${finish.name}`,
      })),
    )
    .filter((option) => matches(option.name))

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    // The picker takes Escape first: the window stays open.
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }

  const chip = (id: string | null, label: string) => {
    const active = query.trim() === '' && filter === id
    return (
      <button
        key={id ?? 'all'}
        type="button"
        aria-pressed={active}
        onClick={() => {
          setQuery('')
          setFilter(id)
        }}
        className={
          'shrink-0 min-h-11 roomy:min-h-8 px-3 rounded-full text-sm whitespace-nowrap cursor-pointer transition-colors ' +
          (active
            ? 'bg-white text-black'
            : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white focus-visible:bg-white/20 focus-visible:text-white')
        }
      >
        {label}
      </button>
    )
  }

  return (
    <section
      ref={panel}
      data-picker
      aria-label={labels.title}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={
        'absolute inset-0 z-10 flex flex-col focus:outline-none ' +
        (fills
          ? 'px-2 md:px-6 md:pt-4 md:pb-6'
          : 'bg-background/95 max-md:bg-background max-md:rounded-lg backdrop-blur-sm roomy:w-[min(52rem,85%)] ' +
            (side === 'gloves'
              ? 'roomy:right-auto roomy:border-r roomy:border-white/10'
              : 'roomy:left-auto roomy:border-l roomy:border-white/10'))
      }
    >
      <div className="flex items-center gap-2 px-2 pt-2">
        <h4 className="flex-1 px-1 text-sm font-semibold text-white">{labels.title}</h4>
        <button type="button" aria-label={labels.close} title="Close" onClick={onClose} className={QUIET_BUTTON}>
          <X aria-hidden className="w-4 h-4" />
        </button>
      </div>
      <div className="px-2 pt-1">
        <input
          ref={search}
          type="search"
          aria-label={labels.search}
          placeholder="Search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            const first = shown.find((option) => !cannotDraw(option.pick))
            if (first) onChoose(first.pick)
          }}
          className="w-full min-h-11 roomy:min-h-9 px-3 rounded-lg bg-white/10 text-white text-base roomy:text-sm placeholder:text-white/40 hover:bg-white/15 focus:bg-white/15 focus:outline-none"
        />
      </div>
      {/* From one edge of the picker to the other: the padding scrolls away with the first type. */}
      <div
        ref={chips}
        role="group"
        aria-label="Types"
        className={
          'flex gap-1.5 overflow-x-auto py-2 shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ' +
          (fills ? '-mx-2 px-4 md:-mx-6 md:px-8' : 'px-2')
        }
      >
        {chip(null, 'All')}
        {types.map((type) => chip(type.id, type.name))}
      </div>
      {shown.length === 0 ? (
        <p className="px-3 py-4 text-sm text-white/50">Nothing matches.</p>
      ) : (
        <ul className="grid grid-cols-2 roomy:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1.5 content-start overflow-y-auto px-2 pb-2 min-h-0 flex-1">
          {shown.map((option) => {
            const chosen = current !== null && samePick(option.pick, current)
            const unavailable = cannotDraw(option.pick)
            return (
              <li key={`${option.pick.type}.${option.pick.finish}`}>
                <button
                  type="button"
                  aria-label={option.name}
                  aria-current={chosen ? 'true' : undefined}
                  disabled={unavailable}
                  onClick={() => onChoose(option.pick)}
                  className={
                    'relative flex w-full h-full flex-col items-stretch gap-1 p-1.5 rounded-lg text-left cursor-pointer transition-colors ' +
                    'disabled:opacity-40 disabled:cursor-default ' +
                    (chosen ? 'bg-white/20' : 'bg-white/5 hover:bg-white/15 focus-visible:bg-white/15')
                  }
                >
                  <FinishPicture kind={kind} pick={option.pick} className="w-full aspect-[4/3]" />
                  <span className="text-[11px] leading-tight text-white/50 truncate">{option.typeName}</span>
                  <span className="text-xs leading-tight text-white">{option.finishName}</span>
                  {unavailable && <span className="text-[11px] text-white/60">Not in 3D yet</span>}
                  {chosen && <Check aria-hidden className="absolute top-1.5 right-1.5 w-4 h-4 text-white" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
