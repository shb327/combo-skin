/** The picker's row of types. It scrolls sideways: by a swipe, by a mouse wheel while the mouse is
 * over it, and, where the main pointer is a mouse or trackpad, by an arrow at each end that has
 * more. The arrows lie over the row's ends, so it keeps its place and height as they come and go. */
import { useEffect, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** A wheel's line in pixels, where the browser counts in lines (Firefox): three to a notch, which
 * is about 100 px elsewhere. */
const LINE_PX = 33

type Way = -1 | 1

/** The room an arrow takes at the row's ends (its scroll padding), or 0 where there are none. */
const arrowRoom = (row: HTMLElement) => parseFloat(getComputedStyle(row).scrollPaddingLeft) || 0

/** Where an element of the row starts and ends, from the start of the row's contents. */
function span(row: HTMLElement, element: Element) {
  const start = row.getBoundingClientRect().left - row.scrollLeft
  const { left, right } = element.getBoundingClientRect()
  return { start: left - start, end: right - start }
}

export function TypeRow({
  fills,
  children,
}: {
  /** It reaches the edges of a form's window, past the picker's own padding. */
  fills: boolean
  /** The types' buttons. The pressed one is in sight when the row appears. */
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  /** Where an arrow's slide is going, so that a second click goes on from there. */
  const goal = useRef<number | null>(null)
  const [more, setMore] = useState({ before: false, after: false })

  useEffect(() => {
    const chosen = row.current?.querySelector('[aria-pressed="true"]')
    if (!row.current || !chosen) return
    // Clear of the arrow, or as far from the edge as the first type is.
    const inset = arrowRoom(row.current) || parseFloat(getComputedStyle(row.current).paddingLeft) || 0
    row.current.scrollLeft = span(row.current, chosen).start - inset
  }, [])

  // Which ends have more, as the row scrolls or changes width.
  useEffect(() => {
    const element = row.current
    if (!element) return
    const look = () => {
      const { scrollLeft, scrollWidth, clientWidth } = element
      if (goal.current !== null && Math.abs(scrollLeft - goal.current) <= 1) goal.current = null
      // A pixel for the browser's rounding.
      const before = scrollLeft > 1
      const after = scrollLeft + clientWidth < scrollWidth - 1
      setMore((now) => (now.before === before && now.after === after ? now : { before, after }))
    }
    element.addEventListener('scroll', look, { passive: true })
    // It also looks once at the start.
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(look) : null
    sizes?.observe(element)
    return () => {
      element.removeEventListener('scroll', look)
      sizes?.disconnect()
    }
  }, [])

  // Not React's onWheel, which is passive and can't keep the page still.
  useEffect(() => {
    const element = box.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      const types = row.current
      if (!types) return
      goal.current = null
      // Left to the browser: a zoom, a sideways swipe, Shift + wheel, a page already scrolling.
      if (event.ctrlKey || event.shiftKey || !event.cancelable) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      if (types.scrollWidth <= types.clientWidth + 1) return
      event.preventDefault()
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? LINE_PX
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? types.clientWidth
            : 1
      types.scrollLeft += event.deltaY * unit
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  // A type the keyboard reaches is clear of the arrows. Not one a press focuses: the row would
  // move away under the pointer.
  const onFocus = (event: FocusEvent) => {
    const types = row.current
    if (!types || !event.target.matches(':focus-visible')) return
    const room = arrowRoom(types)
    if (room === 0) return
    goal.current = null
    const { start, end } = span(types, event.target)
    if (start < types.scrollLeft + room) types.scrollLeft = start - room
    else if (end > types.scrollLeft + types.clientWidth - room) types.scrollLeft = end - types.clientWidth + room
  }

  /** On to the first type not fully in sight on that side, which then starts at the other arrow. */
  const step = (way: Way) => {
    const types = row.current
    if (!types) return
    const room = arrowRoom(types)
    const from = goal.current ?? types.scrollLeft
    const spans = Array.from(types.children, (type) => span(types, type))
    const next =
      way === 1
        ? spans.find(({ end }) => end > from + types.clientWidth - room)
        : spans.filter(({ start }) => start < from + room).at(-1)
    if (!next) return
    const to = way === 1 ? next.start - room : next.end - types.clientWidth + room
    const left = Math.max(0, Math.min(to, types.scrollWidth - types.clientWidth))
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    goal.current = left
    types.scrollTo({ left, behavior: still ? 'instant' : 'smooth' })
  }

  return (
    // --arrow: the arrow, the padding outside it and 0.5rem inside it, which `type-row` keeps clear.
    <div
      ref={box}
      className={`relative shrink-0 ${fills ? '-mx-2 md:-mx-6 [--arrow:3.5rem] md:[--arrow:4.5rem]' : '[--arrow:3rem]'}`}
    >
      {/* From one edge of the picker to the other: the padding scrolls away with the first type. */}
      <div
        ref={row}
        role="group"
        aria-label="Types"
        onFocus={onFocus}
        data-before={more.before || undefined}
        data-after={more.after || undefined}
        className={
          'type-row flex gap-1.5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ' +
          (fills ? 'px-4 md:px-8' : 'px-2')
        }
      >
        {children}
      </div>
      {more.before && <Arrow way={-1} fills={fills} onStep={step} />}
      {more.after && <Arrow way={1} fills={fills} onStep={step} />}
    </div>
  )
}

/** For the mouse only: the keyboard goes through the types themselves. */
function Arrow({ way, fills, onStep }: { way: Way; fills: boolean; onStep(way: Way): void }) {
  const Icon = way === 1 ? ChevronRight : ChevronLeft
  // As far from the edge as the first and the last type are. Its box also keeps a click off the
  // types faded out under it.
  const place =
    way === 1 ? `right-0 pl-2 ${fills ? 'pr-4 md:pr-8' : 'pr-2'}` : `left-0 pr-2 ${fills ? 'pl-4 md:pl-8' : 'pl-2'}`
  return (
    <div className={`hidden mouse:flex absolute inset-y-0 items-center ${place}`}>
      <button
        type="button"
        tabIndex={-1}
        aria-label={way === 1 ? 'More types' : 'Previous types'}
        // The focus stays where it is: the arrow goes at the row's end, and would take it along.
        onMouseDown={(event: MouseEvent) => event.preventDefault()}
        onClick={() => onStep(way)}
        className="flex size-8 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer transition-colors"
      >
        <Icon aria-hidden className="size-4" />
      </button>
    </div>
  )
}
