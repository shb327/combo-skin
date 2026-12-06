import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import { CatalogImage } from './CatalogImage'
import { HERO_PAIRS, heldAlt, patternLine, type HeroItem, type HeroPair, type ItemPicture } from './heroPairs'

/** How long a pair shows before the next, from the end of its entrance. */
const SHOW_MS = 5000
/** From the start of a change to the arriving render landing (and the next 5 s starting). */
const ENTER_MS = 760
/** The whole change: the leaving layers go after it. */
const CHANGE_MS = 1200
/** A horizontal move over the picture longer than this is a swipe. */
const SWIPE_PX = 40
/** The render's shown width, for the browser's choice between the two files. */
const SIZES = '(min-width: 1280px) 640px, (min-width: 768px) 480px, 85vw'

const COUNT = HERO_PAIRS.length
const wrap = (index: number) => (index + COUNT) % COUNT
const srcSet = (pair: HeroPair) => `${pair.held.src800} 800w, ${pair.held.src1600} 1600w`

/** What the hero shows: the pair, and the change that brought it. */
type Show = {
  index: number
  /** Counts changes: a new one restarts the timing and the animations. */
  id: number
  /** 1 for a step forward, -1 for back. */
  dir: 1 | -1
  /** The pair leaving, while its layers animate out. */
  from: number | null
  /** Whether this change animates (not the first pair, not with reduced motion). */
  animate: boolean
  /** Whether a screen reader hears the new pair: after Previous, Next or a swipe, not autoplay. */
  announce: boolean
  /** Whether the arriving render has landed. */
  landed: boolean
}

const FIRST: Show = { index: 0, id: 0, dir: 1, from: null, animate: false, announce: false, landed: true }

function stepped(show: Show, dir: 1 | -1, animate: boolean, announce: boolean): Show {
  return {
    index: wrap(show.index + dir),
    id: show.id + 1,
    dir,
    from: animate ? show.index : null,
    animate,
    announce,
    landed: !animate,
  }
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribeMotion(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {}
  const list = window.matchMedia(REDUCED_MOTION)
  if (typeof list.addEventListener !== 'function') return () => {}
  list.addEventListener('change', onChange)
  return () => list.removeEventListener('change', onChange)
}
const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}
const tabVisible = () => document.visibilityState !== 'hidden'

/** Fetches and decodes a pair's render, in the size this screen would pick, and its door pictures.
 * Resolves with the render's file, also when it fails: the page then loads it as usual. */
function preload(pair: HeroPair): Promise<string> {
  for (const picture of [pair.door.gloves, pair.door.knife]) {
    const door = new Image()
    door.referrerPolicy = 'no-referrer'
    door.src = picture.src ?? picture.fallback ?? ''
  }
  const image = new Image()
  image.sizes = SIZES
  image.srcset = srcSet(pair)
  image.src = pair.held.src800
  const decoded =
    typeof image.decode === 'function'
      ? image.decode()
      : new Promise<void>((done, fail) => {
          image.onload = () => done()
          image.onerror = fail
        })
  return decoded.then(
    () => image.currentSrc || pair.held.src800,
    () => pair.held.src800,
  )
}

/** Whether the focus came from the keyboard (a click on a button focuses it too, in most
 * browsers). */
function keyboardFocus(element: Element) {
  try {
    return element.matches(':focus-visible')
  } catch {
    return true
  }
}

export function Hero() {
  const headingId = useId()
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, () => false)
  const visible = useSyncExternalStore(subscribeVisibility, tabVisible, () => true)
  const [show, setShow] = useState<Show>(FIRST)
  const [firstLoaded, setFirstLoaded] = useState(false)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // Play pressed with the keyboard plays on, though the focus is still in the hero.
  const [playPressed, setPlayPressed] = useState(false)
  // Each preloaded pair's render file, for the glint's mask.
  const [ready, setReady] = useState<Record<number, string>>({})
  const readyRef = useRef(new Set<number>())
  const remaining = useRef(SHOW_MS)
  const waiting = useRef(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  const pair = HERO_PAIRS[show.index]
  const leaving = show.from === null ? null : HERO_PAIRS[show.from]
  const started = firstLoaded || show.id > 0
  const playing =
    !reduced && !paused && !hovered && (!focused || playPressed) && visible && started && show.landed

  const step = (dir: 1 | -1) => setShow((current) => stepped(current, dir, !reduced, true))

  // A change: the render lands, then the layers leaving go.
  useEffect(() => {
    if (!show.animate) return
    const id = show.id
    const landed = setTimeout(() => setShow((s) => (s.id === id ? { ...s, landed: true } : s)), ENTER_MS)
    const done = setTimeout(() => setShow((s) => (s.id === id ? { ...s, from: null } : s)), CHANGE_MS)
    return () => {
      clearTimeout(landed)
      clearTimeout(done)
    }
  }, [show.id, show.animate])

  // Every pair gets its full 5 s.
  useEffect(() => {
    remaining.current = SHOW_MS
  }, [show.id])

  // The next pair, fetched and decoded before its turn. If its turn came first, it goes on now.
  useEffect(() => {
    const next = wrap(show.index + 1)
    if (readyRef.current.has(next)) return
    let current = true
    preload(HERO_PAIRS[next]).then((src) => {
      readyRef.current.add(next)
      setReady((all) => ({ ...all, [next]: src }))
      if (current && waiting.current) {
        waiting.current = false
        setShow((s) => (wrap(s.index + 1) === next ? stepped(s, 1, true, false) : s))
      }
    })
    return () => {
      current = false
    }
  }, [show.index])

  // Autoplay: one timeout for the time left, kept while paused.
  useEffect(() => {
    if (!playing) return
    const startedAt = Date.now()
    const next = wrap(show.index + 1)
    const timer = setTimeout(() => {
      remaining.current = 0
      if (readyRef.current.has(next)) setShow((s) => stepped(s, 1, true, false))
      else waiting.current = true
    }, remaining.current)
    return () => {
      clearTimeout(timer)
      waiting.current = false
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt))
    }
  }, [playing, show.index, show.id])

  const onFocus = (event: FocusEvent) => setFocused(keyboardFocus(event.target))
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setFocused(false)
    setPlayPressed(false)
  }

  const onPointerDown = (event: PointerEvent) => {
    swipe.current = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY }
  }
  const onPointerUp = (event: PointerEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1)
  }

  const run = show.animate ? show.id : null
  const dirStyle = { '--dir': show.dir } as CSSProperties

  return (
    <section
      aria-labelledby={headingId}
      className="@container px-4 pb-16 md:px-16 md:pt-10 md:pb-48 lg:px-44 xl:pt-14"
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <div className="mx-auto grid max-w-[560px] [grid-template-areas:'text'_'picture'_'doors'] xl:h-(--hero-h) xl:max-w-none xl:[--hero-h:600px] wide:w-[calc(var(--u)*1088)] wide:[--hero-h:calc(var(--u)*600)] wide:[--u:max(1px,min(100cqw/1088,(100svh_-_200px)/600))] xl:grid-cols-2 xl:grid-rows-[1fr_auto] xl:overflow-hidden xl:rounded-lg xl:bg-white/5 xl:[grid-template-areas:'text_picture'_'doors_picture'] wide:grid-cols-[calc(var(--u)*560)_minmax(0,1fr)]">
        <div className="[grid-area:text] xl:pt-14 xl:pl-12 wide:pt-[calc(var(--u)*56)] wide:pl-[calc(var(--u)*56)]">
          <p className="font-mono text-[11px] tracking-[0.08em] text-white/55 uppercase md:text-xs">
            CS2 glove + knife library
          </p>
          <h1
            id={headingId}
            className="mt-2.5 text-4xl leading-[46px] font-semibold tracking-[-0.01em] text-white md:mt-4 md:text-[44px] md:leading-[54px] wide:mt-5 wide:text-[56px] wide:leading-[68px]"
          >
            Find your <br />
            perfect{' '}
            <span className="border-r-4 border-accent bg-accent/10 px-2.5 py-0.5 font-bold text-accent wide:px-3.5">
              combo
            </span>
          </h1>
          <p className="mt-3 text-base leading-6 text-white/60 md:mt-4 md:max-w-[420px] md:text-lg md:leading-7 wide:mt-5">
            Gloves and knives that look good together. Pick a side to start.
          </p>
        </div>

        <div
          data-hero-picture
          className="relative mt-5 aspect-[343/288] touch-pan-y overflow-hidden rounded-lg bg-white/5 [grid-area:picture] xl:mt-0 xl:aspect-auto xl:rounded-none xl:bg-transparent"
          onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(true)}
          onPointerLeave={(event) => event.pointerType === 'mouse' && setHovered(false)}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            swipe.current = null
          }}
        >
          <div className="absolute inset-0 xl:inset-auto xl:top-1/2 xl:left-1/2 xl:aspect-[528/600] xl:w-[min(100%,calc(var(--hero-h)*0.88))] xl:-translate-x-1/2 xl:-translate-y-1/2">
            {leaving && (
              <div
                key={`leave-${show.id}`}
                data-leaving
                aria-hidden="true"
                className="hero-layer hero-leave"
                style={{ ...placeVars(leaving), ...dirStyle }}
              >
                <img
                  src={leaving.held.src800}
                  srcSet={srcSet(leaving)}
                  sizes={SIZES}
                  alt=""
                  className="block h-full w-full select-none"
                  draggable={false}
                />
              </div>
            )}
            <div
              key={`pair-${show.index}`}
              className={`hero-layer ${show.animate ? 'hero-enter' : ''}`}
              style={{ ...placeVars(pair), ...dirStyle }}
            >
              <img
                src={pair.held.src800}
                srcSet={srcSet(pair)}
                sizes={SIZES}
                alt={heldAlt(pair)}
                fetchPriority={show.id === 0 ? 'high' : undefined}
                onLoad={() => setFirstLoaded(true)}
                className="block h-full w-full select-none"
                draggable={false}
              />
              {show.animate && (
                <div
                  aria-hidden="true"
                  className={`hero-glint ${show.dir < 0 ? 'hero-glint-back' : ''}`}
                  style={{ maskImage: `url("${ready[show.index] ?? pair.held.src800}")` }}
                />
              )}
            </div>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[70px] bg-linear-to-t from-[#161618f7] via-[#161618d9] via-40% to-[#16161800] md:h-[110px] xl:h-[130px] wide:h-[calc(var(--u)*130)]"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-14 right-8 wide:top-[calc(var(--u)*56)] wide:right-[calc(var(--u)*32)] hidden flex-col gap-2.5 text-right font-mono [text-shadow:0_1px_2px_rgb(0_0_0/0.9),0_0_8px_rgb(0_0_0/0.85),0_0_16px_rgb(0_0_0/0.6)] xl:flex"
          >
            <Details item={pair.gloves} run={run} delay={280} />
            <Details item={pair.knife} run={run} delay={360} />
          </div>

          <p
            data-hero-caption
            aria-hidden="true"
            style={dirStyle}
            className="absolute right-3.5 bottom-3 left-3.5 text-sm leading-5 text-white/85 md:right-[248px] md:bottom-6 md:left-8 wide:right-[calc(var(--u)*248)] wide:bottom-[calc(var(--u)*24)] wide:left-[calc(var(--u)*32)] md:flex md:min-h-11 md:flex-wrap md:items-center md:gap-x-[0.3em] md:text-base md:leading-6"
          >
            <Word text={pair.caption.gloves} old={leaving?.caption.gloves} run={run} />{' '}
            <span className="font-medium text-accent">+</span>{' '}
            <Word text={pair.caption.knife} old={leaving?.caption.knife} run={run} late />
          </p>

          <div className="absolute top-1 right-1.5 left-1 flex items-center justify-between md:top-auto md:right-8 md:bottom-6 md:left-auto wide:right-[calc(var(--u)*32)] wide:bottom-[calc(var(--u)*24)] md:justify-end md:gap-2 wide:gap-[calc(var(--u)*8)]">
            <div className="flex items-center md:gap-1 wide:gap-[calc(var(--u)*4)]">
              <Control label="Previous pair" onClick={() => step(-1)}>
                <path d="M15 6l-6 6 6 6" />
              </Control>
              <span className="font-mono text-[11px] text-white/55 md:min-w-16 md:text-center md:text-xs wide:min-w-[calc(var(--u)*64)] wide:text-[calc(var(--u)*12)]">
                {String(show.index + 1).padStart(2, '0')} / {COUNT}
              </span>
              <Control label="Next pair" onClick={() => step(1)}>
                <path d="M9 6l6 6-6 6" />
              </Control>
            </div>
            {!reduced && (
              <Control
                label={paused ? 'Play' : 'Pause'}
                onClick={() => {
                  setPaused(!paused)
                  setPlayPressed(paused)
                }}
                filled
              >
                {paused ? (
                  <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
                ) : (
                  <>
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </>
                )}
              </Control>
            )}
          </div>

          <div
            aria-hidden="true"
            data-playback-line
            className="absolute right-3.5 bottom-0 left-3.5 grid h-0.5 grid-cols-10 gap-[3px] md:right-8 md:left-8 md:gap-1 wide:h-[calc(var(--u)*2)] wide:gap-[calc(var(--u)*4)] wide:right-[calc(var(--u)*32)] wide:left-[calc(var(--u)*32)]"
          >
            {HERO_PAIRS.map((_, i) => (
              <div key={i} className={`relative overflow-hidden ${i < show.index ? 'bg-white/25' : 'bg-white/8'}`}>
                {i === show.index &&
                  (reduced ? (
                    <div className="absolute inset-0 bg-accent" />
                  ) : (
                    show.landed && (
                      <div
                        key={show.id}
                        className="hero-fill absolute inset-0 bg-accent"
                        style={{ animationPlayState: playing ? 'running' : 'paused' }}
                      />
                    )
                  ))}
              </div>
            ))}
          </div>

          <p className="sr-only" aria-live={show.announce ? 'polite' : 'off'}>
            {`${pair.caption.gloves} + ${pair.caption.knife}. ${describe(pair.gloves)} ${describe(pair.knife)}`}
          </p>
        </div>

        <div className="mt-2 [grid-area:doors] xl:mt-0 xl:self-end xl:pb-14 xl:pl-12 wide:pb-[calc(var(--u)*56)] wide:pl-[calc(var(--u)*56)]">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-1 xl:w-[360px] wide:w-[calc(var(--u)*360)] wide:gap-[calc(var(--u)*8)]">
            <Door to="/gloves" label="Browse by gloves" src={pair.door.gloves} old={leaving?.door.gloves} run={run} />
            <Door to="/knives" label="Browse by knives" src={pair.door.knife} old={leaving?.door.knife} run={run} />
          </div>
        </div>
      </div>
    </section>
  )
}

/** The render's place on the phone and desktop stages, for `.hero-layer`. */
function placeVars(pair: HeroPair) {
  const { desktop: d, phone: p } = pair
  return {
    aspectRatio: String(pair.held.ratio),
    '--px': `${p.x}%`,
    '--py': `${p.y}%`,
    '--pw': `${p.w}%`,
    '--pt': `${p.tilt}deg`,
    '--dx': `${d.x}%`,
    '--dy': `${d.y}%`,
    '--dw': `${d.w}%`,
    '--dt': `${d.tilt}deg`,
  } as CSSProperties
}

function describe(item: HeroItem) {
  return `${item.name}${item.wear ? `, ${item.wear}` : ''}, ${patternLine(item)}.`
}

function Control({
  label,
  onClick,
  filled = false,
  children,
}: {
  label: string
  onClick: () => void
  filled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-11 wide:size-[calc(var(--u)*44)] items-center justify-center rounded-lg text-white/70 transition-colors duration-200 hover:bg-white/12 hover:text-white focus-visible:bg-white/12 focus-visible:text-white md:bg-white/6 md:text-white/80"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={filled ? 'size-3.5 md:size-4 wide:size-[calc(var(--u)*16)]' : 'size-4 md:size-[18px] wide:size-[calc(var(--u)*18)]'}
        fill={filled ? 'currentColor' : 'none'}
        stroke={filled ? 'none' : 'currentColor'}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  )
}

/** A caption word: on a change, the old one slides out and the new one in, unless they match. */
function Word({ text, old, run, late = false }: { text: string; old?: string; run: number | null; late?: boolean }) {
  const changes = run !== null && old !== undefined && old !== text
  return (
    <span className="relative inline-block overflow-y-clip align-top">
      {changes && (
        <span
          key={`out-${run}`}
          data-leaving
          className={`hero-word-out absolute top-0 left-0 whitespace-nowrap ${late ? 'hero-late' : ''}`}
        >
          <Short text={old} />
        </span>
      )}
      <span key={`in-${changes ? run : 0}`} className={`inline-block ${changes ? 'hero-word-in' : ''} ${late ? 'hero-late' : ''}`}>
        <Short text={text} />
      </span>
    </span>
  )
}

/** A caption word, with a trailing " Knife" shown only from 1536 px: below that a long caption
 * would wrap, and "Stiletto" reads as well as "Stiletto Knife". */
function Short({ text }: { text: string }) {
  if (!text.endsWith(' Knife')) return text
  return (
    <>
      {text.slice(0, -' Knife'.length)}
      <span data-knife-word className="hidden 2xl:inline">
        {' Knife'}
      </span>
    </>
  )
}

/** One item in the picture's corner: its name and wear, then its pattern. */
function Details({ item, run, delay }: { item: HeroItem; run: number | null; delay: number }) {
  return (
    <div data-hero-item>
      <div className="text-[10px] leading-[14px] tracking-[0.06em] text-white/75 uppercase">
        <Decode text={item.name} run={run} delay={delay} />
        {item.wear && (
          <>
            {' '}
            <span className="ml-1 text-accent">
              <Decode text={item.wear} run={run} delay={delay + 420} duration={160} />
            </span>
          </>
        )}
      </div>
      <div className="mt-0.5 text-[9px] leading-3 tracking-[0.04em] text-white/50">
        <Decode text={patternLine(item)} run={run} delay={delay + 120} />
      </div>
    </div>
  )
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/'
const scramble = (text: string) => text.replace(/[^\s|]/g, () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)])

/** Text that, on each new `run`, decodes left to right through random characters. */
function Decode({
  text,
  run,
  delay = 0,
  duration = 420,
}: {
  text: string
  run: number | null
  delay?: number
  duration?: number
}) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const span = ref.current!
    span.textContent = text
    if (run === null || typeof requestAnimationFrame !== 'function') return
    let frame = 0
    let start = -1
    let drawn = -Infinity
    const tick = (now: number) => {
      if (start < 0) start = now
      const progress = (now - start - delay) / duration
      if (progress >= 1) {
        span.textContent = text
        return
      }
      // New characters every 40 ms: it reads as motion, not noise.
      if (now - drawn >= 40) {
        drawn = now
        const shown = Math.max(0, Math.floor(progress * text.length))
        span.textContent = text.slice(0, shown) + scramble(text.slice(shown))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      span.textContent = text
    }
  }, [text, run, delay, duration])
  return <span ref={ref} />
}

/** A "Browse by" link; from 768 px with the catalog picture of the current pair's gloves or knife,
 * cross-fading on a change. */
function Door({
  to,
  label,
  src,
  old,
  run,
}: {
  to: string
  label: string
  src: ItemPicture
  old?: ItemPicture
  run: number | null
}) {
  const changes = run !== null && old !== undefined && old.src !== src.src
  return (
    <Link
      to={to}
      className="group flex h-16 items-center justify-between gap-2 rounded-lg bg-white/6 pr-2.5 pl-3.5 transition-colors duration-200 hover:bg-white/10 focus-visible:bg-white/10 md:h-[72px] md:justify-start md:gap-3.5 md:pr-3.5 md:pl-2 wide:h-[calc(var(--u)*72)] wide:gap-[calc(var(--u)*14)] wide:pr-[calc(var(--u)*14)] wide:pl-[calc(var(--u)*8)]"
    >
      <span className="relative hidden h-[45px] w-[60px] shrink-0 md:block wide:h-[calc(var(--u)*45)] wide:w-[calc(var(--u)*60)]">
        {changes && (
          <CatalogImage
            key={`out-${run}`}
            data-leaving
            src={old.src}
            fallback={old.fallback}
            alt=""
            className="hero-fade-out absolute inset-0 h-full w-full object-contain select-none"
            draggable={false}
          />
        )}
        <CatalogImage
          key={`in-${changes ? run : 0}-${src.src}`}
          src={src.src}
          fallback={src.fallback}
          alt=""
          className={`absolute inset-0 h-full w-full object-contain select-none ${changes ? 'hero-fade-in' : ''}`}
          draggable={false}
        />
      </span>
      <span className="text-[15px] leading-5 font-medium text-white md:flex-1 md:text-[17px] md:leading-[22px] wide:text-[calc(var(--u)*17)] wide:leading-[calc(var(--u)*22)]">{label}</span>
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/8 text-white transition-[translate,background-color,color] duration-200 group-hover:translate-x-[3px] group-hover:bg-accent group-hover:text-black group-focus-visible:translate-x-[3px] group-focus-visible:bg-accent group-focus-visible:text-black md:size-11 wide:size-[calc(var(--u)*44)]"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-[18px] md:size-5 wide:size-[calc(var(--u)*20)]"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </Link>
  )
}
