/** The home page's second section: the playground's teaser, whose button loads the 3D view on the
 * starting pair. Nothing of the view loads before the click (or, when saving data, before
 * "Load 3D view"). Until the view's first frame, the teaser stays, with the loader, the download warning
 * or a first-load failure in the button's place; the view loads under it in the same box, out of
 * reach, and takes the box at its first frame, so its iframe never moves in the page (moving one
 * reloads it). Close brings the teaser back. */
import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'
import { useCloseViewer, useOpenViewer } from '@/viewer/open'
import { PLAYGROUND } from '@/viewer/pair'
import { useViewerState, type ActiveView } from '@/viewer/state'
import { hasWebGL2 } from '@/viewer/webgl'
import { LoadingBar } from './LoadingBar'
import { PLAYGROUND_HEADING, PLAYGROUND_LINE, PLAYGROUND_WARNING } from './playgroundText'
import { TeaserImage } from './TeaserImage'

const PlaygroundWindow = lazy(() => import('@/viewer/PlaygroundWindow'))

const PICTURE = 'block w-full h-auto aspect-video object-cover select-none'
/** The button's place under the line, which its loader, warning and failures take. */
const SLOT = 'mt-6 md:mt-10'
// Focus shows as the hover's look, as on every button of the site (index.css).
const PRIMARY =
  'min-h-11 px-6 rounded-lg bg-accent text-black font-semibold hover:bg-accent/85 focus-visible:bg-accent/85 cursor-pointer transition-colors'
const SECONDARY =
  'min-h-11 px-4 rounded-lg text-white/80 hover:text-white focus-visible:text-white cursor-pointer transition-colors'

/** The room the playground keeps under the app bar. The stylesheet gives it only where the playground
 * fits the screen (index.css), so on a phone it is 0 and nothing below moves the page. */
const underAppBar = (box: HTMLElement) => parseFloat(getComputedStyle(box).scrollMarginTop) || 0

/** Moves the page so that all of the playground is in sight: not when it already is, nor when the
 * visitor has scrolled past it while it loaded. */
function bringIntoSight(box: HTMLElement) {
  const line = underAppBar(box)
  const { top, bottom } = box.getBoundingClientRect()
  if (line === 0 || bottom <= line || top >= window.innerHeight) return
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  box.scrollIntoView({ block: 'nearest', behavior: still ? 'instant' : 'smooth' })
}

/** Keeps the playground in sight when the window's size or zoom changes, if all of it was: the hero
 * above it changes height with the window, which would push it off the screen. */
function keepInSight(box: HTMLElement) {
  let whole = false
  // In full screen the box is empty: what it was before counts.
  const look = () => {
    if (document.fullscreenElement) return
    const line = underAppBar(box)
    const { top, bottom } = box.getBoundingClientRect()
    // A pixel for the browser's rounding.
    whole = line > 0 && top >= line - 1 && bottom <= window.innerHeight + 1
  }
  const onResize = () => {
    if (whole && !document.fullscreenElement) box.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
  look()
  window.addEventListener('scroll', look, { passive: true })
  window.addEventListener('resize', onResize)
  return () => {
    window.removeEventListener('scroll', look)
    window.removeEventListener('resize', onResize)
  }
}

const ID = 'playground'

/** What a visitor does to the page, after which it is theirs to move. */
const ACTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const

/** The home page's address with `#playground` opens it at this section, under the app bar (the
 * section's scroll margin), after `ScrollToTop` has put the page at its top. It is kept there while
 * what is above it loads and changes height, until the visitor does anything. */
function useOpenAtPlayground(section: RefObject<HTMLElement | null>) {
  const { hash } = useLocation()
  useEffect(() => {
    const element = section.current
    if (hash !== `#${ID}` || !element) return
    // A reload opens there too, not where the visitor had scrolled to. Set back on leaving this
    // address, when the history entry is already the next one's.
    history.scrollRestoration = 'manual'
    let placed = 0
    const place = () => {
      element.scrollIntoView?.({ block: 'start', behavior: 'instant' })
      placed = window.scrollY
    }
    place()
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    sizes?.observe(document.body)
    const stop = () => {
      sizes?.disconnect()
      for (const act of ACTS) window.removeEventListener(act, stop)
      window.removeEventListener('scroll', onScroll)
    }
    // A scroll that none of those began: the scroll bar, or a screen reader.
    const onScroll = () => {
      if (Math.abs(window.scrollY - placed) > 1) stop()
    }
    for (const act of ACTS) window.addEventListener(act, stop, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      stop()
      history.scrollRestoration = 'auto'
    }
  }, [hash, section])
}

export function PlaygroundSection() {
  const [state] = useViewerState()
  const open = useOpenViewer()
  const close = useCloseViewer()
  const headingId = useId()
  const offered = open !== null && !state.noWebGL2 && hasWebGL2()
  const active = state.active?.comboId === PLAYGROUND ? state.active : null
  const phase = active?.phase ?? null

  // Whether the view has drawn its first frame since it was opened: from then on it holds every
  // load, error and change itself.
  const [shown, setShown] = useState(false)
  if (shown && !active) setShown(false)
  if (!shown && phase === 'loaded') setShown(true)
  const mounted = active !== null && (shown || phase === 'loading' || phase === 'loaded')

  const section = useRef<HTMLElement>(null)
  useOpenAtPlayground(section)

  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!shown || !box.current) return
    box.current.querySelector<HTMLElement>('[data-playground-view]')?.focus({ preventScroll: true })
    bringIntoSight(box.current)
    return keepInSight(box.current)
  }, [shown])

  const heading = (
    <h2 id={headingId} className={shown ? 'sr-only' : 'text-3xl max-md:leading-[46px] md:text-5xl wide:text-[56px] font-semibold text-white'}>
      {PLAYGROUND_HEADING.lead}{' '}
      <span className="text-accent font-bold border-r-4 border-accent bg-accent/10 px-2 py-1 max-md:py-0.5">
        {PLAYGROUND_HEADING.accent}
      </span>
    </h2>
  )

  return (
    // The scroll margin, with the section's padding, puts the box 1rem under the app bar.
    <section
      ref={section}
      id={ID}
      aria-labelledby={headingId}
      className="px-4 md:px-16 lg:px-44 py-8 md:py-16 scroll-mt-[calc(var(--app-bar)-1rem)] md:scroll-mt-[calc(var(--app-bar)-3rem)]"
    >
      <div
        ref={box}
        className={`playground-box relative rounded-lg ${shown ? 'bg-white/5' : 'overflow-hidden'}`}
      >
        {shown && heading}
        {mounted && (
          // Under the teaser, clipped to its height, until the first frame.
          <div inert={!shown} className={shown ? undefined : 'absolute inset-x-0 top-0'}>
            <Suspense fallback={null}>
              <PlaygroundWindow />
            </Suspense>
          </div>
        )}
        {!shown && (
          <div data-teaser className="playground-teaser relative bg-background">
            <div className="bg-white/5">
              <TeaserImage className={PICTURE} />
              <div className="p-4 md:absolute md:inset-x-0 md:top-0 md:px-10 md:pt-10 md:pb-28 2xl:pb-60 md:text-center md:teaser-fade">
                {heading}
                <p className="text-white/80 text-base md:text-lg mt-4 md:max-w-xl md:mx-auto">{PLAYGROUND_LINE}</p>
                {active ? (
                  <Status active={active} onCancel={close} />
                ) : offered ? (
                  <button type="button" onClick={() => open(PLAYGROUND)} className={`${SLOT} ${PRIMARY}`}>
                    Try it in 3D
                  </button>
                ) : (
                  <p className={`${SLOT} text-white/60 text-sm`}>3D needs a browser with WebGL2.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

/** In the button's place before the first frame: the download warning, the loader, or a failure.
 * Each takes the focus from the button it replaces, without moving the page. */
function Status({ active, onCancel }: { active: ActiveView; onCancel(): void }) {
  const [, dispatch] = useViewerState()
  const { comboId, attempt, phase, failure, progress } = active
  const focused = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    focused.current?.focus({ preventScroll: true })
  }, [phase, attempt])

  const announcement = phase === 'error' ? (failure?.text ?? '') : phase === 'warning' ? '' : 'Loading 3D view'
  const status = (
    <span role="status" className="sr-only">
      {announcement}
    </span>
  )

  if (phase === 'warning') {
    return (
      <div data-teaser-slot className={SLOT}>
        {active.dataWarning && <p className="text-white/80 text-sm md:max-w-md md:mx-auto">{PLAYGROUND_WARNING}</p>}
        <div className="flex gap-2 mt-3 md:justify-center">
          <button
            ref={(button) => {
              focused.current = button
            }}
            type="button"
            onClick={() => dispatch({ type: 'confirm', comboId })}
            className={PRIMARY}
          >
            Load 3D view
          </button>
          <button type="button" onClick={onCancel} className={SECONDARY}>
            Cancel
          </button>
        </div>
        {status}
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div
        data-teaser-slot
        ref={(group) => {
          if (!failure?.retryable) focused.current = group
        }}
        tabIndex={-1}
        className={`${SLOT} min-h-11 flex flex-col md:items-center justify-center gap-3 focus:outline-none`}
      >
        <p className="text-white/80 text-sm">{failure?.text}</p>
        {failure?.retryable && (
          <div>
            <button
              ref={(button) => {
                focused.current = button
              }}
              type="button"
              onClick={() => dispatch({ type: 'retry', comboId })}
              className={PRIMARY}
            >
              Try again
            </button>
          </div>
        )}
        {status}
      </div>
    )
  }

  return (
    <div
      data-teaser-slot
      ref={(group) => {
        focused.current = group
      }}
      role="group"
      aria-label="3D view"
      tabIndex={-1}
      className={`${SLOT} min-h-11 flex flex-col items-start md:items-center justify-center focus:outline-none`}
    >
      <LoadingBar key={attempt} {...progress} text="Loading 3D view…" className="w-40 md:w-56" />
      {status}
    </div>
  )
}
