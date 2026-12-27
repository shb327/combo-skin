/** The 3D window: a modal dialog over the page with the combo's name and rating, the 3D view,
 * the game's actions and the map and agent choices. Loaded on the first "View in 3D" (with the
 * agent list), so its code is not in the page's main chunk. The playground (`PlaygroundWindow.tsx`)
 * is the same shell and body `inline`, in the home page's own box instead of a dialog, with a pair
 * that changes.
 *
 * Until the combo is drawn the window shows its loader (`Loader.tsx`): the screenshot blurred and
 * darkened, with the finish pictures, the name and the bar centred over it; then the loader fades
 * out over 200 ms (at once with reduced motion). A later change shows the same centre over the last
 * frame, darkened, from 250 ms after it starts. Each attempt is its own iframe
 * (`ComboViewer`); a change of map or agent is a `cs3d:load` in the same iframe, over the last
 * frame. Closing (Close, Escape, Escape forwarded from inside the view, Back, leaving the page)
 * goes through `onClose`, which the host turns into the address and the visit's state.
 *
 * On a phone held upright the dialog covers the loading or drawn view, and all but Close, with
 * `RotateScreen.tsx`, until the phone is turned. */
import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { Maximize2, Minimize2, X } from 'lucide-react'
import type { PublicCombo } from '@/api/client'
import { LoadingBar } from '@/components/LoadingBar'
import { scoreColor } from '@/components/score'
import { count } from '@/usage/count'
import { ComboViewer, type ViewerCommands, type ViewerHandlers } from './ComboViewer'
import { offersAction, type Capabilities } from './features'
import { BAR_WIDTH, Centre, LoadingLayer } from './Loader'
import { VIEWER_ORIGIN, failureFor, unavailableText, type Action } from './messages'
import { fieldsLoad, fieldsUrl, type Choice } from './params'
import { RotateScreen } from './RotateScreen'
import { useViewerState, type ActiveView } from './state'
import { comboTarget, type ViewTarget } from './target'
import { TouchCover } from './TouchCover'
import { useUprightPhone } from './uprightPhone'
import { ViewerControls } from './ViewerControls'

/** Called once per opening, when the combo is first drawn: a retry or a reload adds none. */
export type OnViewerLoaded = (view: { comboId: string; ms: number | null }) => void

/** The screenshot's width in the window. */
const SIZES = '(min-width: 1024px) calc(100vw - 378px), (min-width: 768px) calc(100vw - 154px), 100vw'
const FADE_MS = 200

// Focus shows as the hover's look, as on every button of the site (index.css).
const HEADER_BUTTON =
  'flex items-center justify-center gap-1.5 min-h-11 min-w-11 roomy:min-h-9 roomy:min-w-9 px-2 rounded-lg ' +
  'text-white/70 text-sm hover:text-white hover:bg-white/10 focus-visible:text-white focus-visible:bg-white/10 ' +
  'cursor-pointer transition-colors'

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** In the page, on a phone, the view is static: this holds what it draws instead. */
const VIEW_CONTENTS = 'absolute inset-0 max-md:relative max-md:h-full overflow-hidden rounded-lg'

/** The view: in a dialog, filling a phone's screen and 16:9 on larger ones; in the page, 16:9 from
 * 768 px wide, lower where the playground must fit the screen (index.css), and on a phone the
 * height the screen has left under the app bar and above the controls (the 22rem), from 15rem to
 * 3:4. There it is static, so that a picker, inside it, covers the whole playground. */
const viewClass = (inline: boolean) =>
  'viewer-window-view relative w-full bg-black overflow-hidden ' +
  (inline
    ? 'max-md:static max-md:h-[clamp(15rem,100svh_-_22rem,(100vw_-_3rem)*4/3)] md:aspect-video rounded-lg'
    : 'flex-1 min-h-0 roomy:flex-none roomy:aspect-video roomy:rounded-lg')

const touchFirst = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches

export default function ViewerWindow({
  combo,
  onClose,
  onLoaded,
}: {
  combo: PublicCombo
  onClose(): void
  onLoaded?: OnViewerLoaded
}) {
  const target = useMemo(() => comboTarget(combo), [combo])
  const told = useRef(false)
  const onFirstLoaded: OnViewerLoaded = (view) => {
    if (told.current) return
    told.current = true
    onLoaded?.(view)
  }
  return (
    <WindowShell
      windowId={combo.id}
      name={target.name}
      rating={target.rating}
      onClose={onClose}
      Body={WindowBody}
      bodyProps={{ target, onLoaded: onFirstLoaded }}
    />
  )
}

/** What the shell gives the window's body, one per attempt. */
export interface ShellProps {
  active: ActiveView
  /** In the page (the playground), not a dialog over it: Escape does not close it. */
  inline: boolean
  inspectRef: RefObject<(() => void) | null>
  listOpenRef: RefObject<boolean>
  onClose(): void
}

/** The dialog (or, `inline`, the page's box), its name row with Full screen and Close, and the
 * body of the open attempt. */
export function WindowShell<P extends object>({
  windowId,
  inline = false,
  name,
  rating,
  onClose,
  Body,
  bodyProps,
}: {
  windowId: string
  inline?: boolean
  name: string
  /** A library combo's rating; null shows none. */
  rating: number | null
  onClose(): void
  Body: ComponentType<P & ShellProps>
  bodyProps: P
}) {
  const [state] = useViewerState()
  const active = state.active?.comboId === windowId ? state.active : null
  const dialog = useRef<HTMLDialogElement>(null)
  // What goes full screen: the browsers' Fullscreen API refuses a dialog element itself.
  const frame = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const rotateId = useId()
  // Set by the view while an action can be played: F on the window's own controls.
  const inspect = useRef<(() => void) | null>(null)
  // A map or agent list is open: it takes Escape first.
  const listOpen = useRef(false)
  const latestClose = useRef(onClose)
  // Whether the window is still meant to be open, for a close the browser makes by itself.
  const activeRef = useRef(true)
  useEffect(() => {
    latestClose.current = onClose
  })
  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
    }
  }, [])

  // Modal from the start: the page behind is inert and does not scroll; both undone on close.
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const root = document.documentElement.style
    const before = { overflow: root.overflow, scrollbarGutter: root.scrollbarGutter }
    root.overflow = 'hidden'
    root.scrollbarGutter = 'stable'
    // On a phone the page behind is hidden too (index.css): iOS Safari's floating toolbar shows
    // the page below the viewport, where the window cannot reach.
    document.documentElement.classList.add('viewer-open')
    if (!element.open) {
      // The browser gives the focus back on closing to what had it on opening: let it go first,
      // so closing leaves the focus on no button ("View in 3D" would show as hovered).
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      element.showModal()
    }
    closeButton.current?.focus()
    return () => {
      if (element.open) element.close()
      document.documentElement.classList.remove('viewer-open')
      root.overflow = before.overflow
      root.scrollbarGutter = before.scrollbarGutter
    }
  }, [])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'f' && event.key !== 'F') return
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as HTMLElement
    // Typing in a search, or choosing in the playground's pickers, plays nothing.
    if (target.closest('input, textarea, select, [data-picker]')) return
    if (inspect.current) {
      event.preventDefault()
      inspect.current()
    }
  }

  // The download message and errors show upright too.
  const upright = useUprightPhone()
  const rotate = !inline && upright && (active?.phase === 'loading' || active?.phase === 'loaded')
  // What had the focus is covered: only Close is left.
  useLayoutEffect(() => {
    if (rotate) closeButton.current?.focus()
  }, [rotate])

  const body = active && (
    <Body
      key={active.attempt}
      {...bodyProps}
      active={active}
      inline={inline}
      inspectRef={inspect}
      listOpenRef={listOpen}
      onClose={onClose}
    />
  )
  const Title = inline ? 'h3' : 'h2'
  const content = (
    <div
      ref={frame}
      data-window
      {...(inline
        ? { 'data-playground-view': '', role: 'region', 'aria-labelledby': titleId, tabIndex: -1, onKeyDown }
        : {})}
      className={
        inline
          ? 'viewer-window-frame playground-frame relative flex flex-col w-full min-w-0 gap-2 p-2 md:p-3 bg-background rounded-lg focus:outline-none'
          : 'viewer-window-frame relative flex flex-col flex-none h-[100dvh] w-full min-w-0 min-h-0 bg-background ' +
            'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ' +
            'pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ' +
            'roomy:flex-1 roomy:h-auto roomy:p-3 roomy:gap-2'
      }
    >
      <div
        className={
          inline
            ? // On a phone the buttons sit over the view's corner, to leave the view more height.
              'flex items-start gap-2 max-md:gap-0 max-md:absolute max-md:top-4 max-md:right-4 max-md:z-[5] max-md:rounded-lg max-md:bg-black/60'
            : 'flex items-start gap-2 px-3 pt-2 pb-2 roomy:p-0 short:absolute short:top-1 short:right-1 short:z-20 short:p-0 ' +
              // Close stays over the rotate screen.
              (rotate ? 'relative z-20' : '')
        }
      >
        <div className={`flex-1 min-w-0 flex items-center gap-2 ${inline ? 'self-center' : 'short:hidden'} ${rotate ? 'invisible' : ''}`}>
          {/* In the page, the name is for screen readers only: the view and the choices show it. */}
          <Title id={titleId} className={inline ? 'sr-only' : 'text-sm roomy:text-base font-semibold text-white'}>
            {name}
          </Title>
          {rating !== null && (
            <span
              aria-label={`Rating ${rating}`}
              className="shrink-0 px-2 py-0.5 rounded-full border border-current text-xs roomy:text-sm font-bold"
              style={{ color: scoreColor(rating) }}
            >
              {rating}
            </span>
          )}
        </div>
        <HeaderButtons frame={frame} closeButton={closeButton} closeOnly={rotate} onClose={onClose} />
      </div>
      {inline ? (
        body
      ) : (
        <>
          {/* In the window from the start, so that the rotate screen is read out when it comes; a
              window that opens on it has it as its description. */}
          <div id={rotateId} aria-live="polite" className={rotate ? 'absolute inset-0 z-10' : 'absolute'}>
            {rotate && <RotateScreen />}
          </div>
          {/* Covered, the view keeps loading but nothing in it can be reached. */}
          <div className="contents" inert={rotate}>
            {body}
          </div>
        </>
      )}
    </div>
  )

  if (inline) return content

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={rotate ? rotateId : undefined}
      onCancel={(event) => {
        // Escape on the window's own controls: the same close as the button, so the viewer is
        // cleaned up. An open map or agent list keeps it.
        event.preventDefault()
        if (!listOpen.current) latestClose.current()
      }}
      onClose={() => {
        // The browser closed the dialog by itself (Chrome may answer Escape without a cancelable
        // cancel event): close the window properly. A close event while the dialog is open again
        // is a stale one (the dialog was closed and reopened), and is ignored.
        if (dialog.current && !dialog.current.open && activeRef.current) latestClose.current()
      }}
      onKeyDown={onKeyDown}
      className={
        // On a phone the window fills the large viewport, so nothing of the page shows under a
        // browser toolbar that floats over it (iOS Safari); its contents keep to the dynamic
        // viewport and clear of the notch and home indicator.
        'viewer-window m-0 p-0 w-full max-w-none h-[100lvh] max-h-none bg-background text-white open:flex ' +
        'backdrop:bg-black/70 roomy:m-auto roomy:h-fit roomy:max-h-[100dvh] roomy:max-w-[100vw] ' +
        'roomy:rounded-xl roomy:border roomy:border-white/10'
      }
    >
      {content}
    </dialog>
  )
}

/** Full screen (on the window's contents, where the browser allows it on an element) and Close. */
function HeaderButtons({
  frame,
  closeButton,
  closeOnly,
  onClose,
}: {
  frame: RefObject<HTMLDivElement | null>
  closeButton: RefObject<HTMLButtonElement | null>
  closeOnly: boolean
  onClose(): void
}) {
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frame.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [frame])

  // Decided by the document, not the label, in case a `fullscreenchange` is still to come.
  const toggle = () => {
    // A browser may refuse either (no permission, or no longer in full screen): nothing changes.
    const settle = () => setFullscreen(!!document.fullscreenElement && document.fullscreenElement === frame.current)
    if (document.fullscreenElement && document.fullscreenElement === frame.current) {
      document.exitFullscreen().then(settle, settle)
    } else {
      frame.current?.requestFullscreen().then(settle, settle)
    }
  }

  return (
    <div className="flex gap-1 shrink-0 short:drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
      {document.fullscreenEnabled && (
        <button
          type="button"
          aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
          title={fullscreen ? 'Exit full screen' : 'Full screen'}
          onClick={toggle}
          className={`${HEADER_BUTTON} ${closeOnly ? 'invisible' : ''}`}
        >
          {fullscreen ? <Minimize2 aria-hidden className="w-4 h-4" /> : <Maximize2 aria-hidden className="w-4 h-4" />}
        </button>
      )}
      <button ref={closeButton} type="button" aria-label="Close" title="Close" onClick={onClose} className={HEADER_BUTTON}>
        <X aria-hidden className="w-5 h-5" />
      </button>
    </div>
  )
}

/** A change the viewer could not draw: the last scene stays, with this note. */
interface Notice {
  text: string
  retry: Request | null
}

/** What one load asks the viewer for: the items (a combo, or a playground pair), map and agent. */
interface Request {
  target: ViewTarget
  choice: Choice
  /** What the visitor picked for it, counted once it's drawn. */
  picked?: 'map' | 'agent'
}

const sameChoice = (a: Choice, b: Choice) => a.map === b.map && a.agent === b.agent
const FIELDS = ['knife', 'knife_paint', 'knife_float', 'knife_seed', 'gloves', 'gloves_paint', 'gloves_float', 'gloves_seed'] as const
const changed = (a: ViewTarget, b: ViewTarget, names: readonly (typeof FIELDS)[number][]) =>
  names.some((name) => a.fields[name] !== b.fields[name])
// The playground changes a pair's float and seed under the same key.
const sameTarget = (a: ViewTarget, b: ViewTarget) => a.key === b.key && !changed(a, b, FIELDS)
const sameRequest = (a: Request, b: Request) => sameTarget(a.target, b.target) && sameChoice(a.choice, b.choice)

/** The fields a live change may change: each item's float and seed (spec 033). */
const LOOK_FIELDS = ['knife_float', 'knife_seed', 'gloves_float', 'gloves_seed'] as const
/** The same items, map and agent: only floats and seeds may differ (a Vanilla knife has neither). */
const onlyLook = (a: Request, b: Request) =>
  a.target.key === b.target.key &&
  sameChoice(a.choice, b.choice) &&
  !changed(a.target, b.target, ['knife', 'knife_paint', 'gloves', 'gloves_paint'])
/** The floats and seeds of `next` that differ from `from`'s. A seed left out (0) is sent as 0, so
 * the viewer doesn't keep the one before. */
function lookFields(next: ViewTarget, from: ViewTarget): Record<string, string> {
  const value = (target: ViewTarget, name: (typeof LOOK_FIELDS)[number]) =>
    target.fields[name] ?? (name.endsWith('_seed') ? '0' : undefined)
  const look: Record<string, string> = {}
  for (const name of LOOK_FIELDS) {
    const v = value(next, name)
    if (v !== undefined && v !== value(from, name)) look[name] = v
  }
  return look
}

/** Whether a target is a combo, which has an agent of its own (or null), not a playground pair. */
const isCombo = (target: ViewTarget): target is ViewTarget & { agent: number | null } => target.agent !== undefined
/** The agent of a combo's open window: the last drawn, else the combo's own. */
const windowAgent = (target: { agent: number | null }, active: ActiveView) =>
  active.agent === undefined ? target.agent : active.agent

const WEAR_TEXT = 'Loading the wear…'
const PATTERN_TEXT = 'Loading the pattern…'

/** What a change loads, said under its bar. */
function changeText(next: Request, from: Request): string {
  const [a, b] = [next.target, from.target]
  if (a.key !== b.key || changed(a, b, ['gloves', 'gloves_paint', 'knife', 'knife_paint'])) {
    return changed(a, b, ['gloves', 'gloves_paint']) ? 'Loading the gloves…' : 'Loading the knife…'
  }
  const floats = changed(a, b, ['gloves_float', 'knife_float'])
  const seeds = changed(a, b, ['gloves_seed', 'knife_seed'])
  // Both of one item ("Reset" in the playground).
  if (floats && seeds) return changed(a, b, ['gloves_float', 'gloves_seed']) ? 'Loading the gloves…' : 'Loading the knife…'
  if (floats) return WEAR_TEXT
  if (seeds) return PATTERN_TEXT
  if (next.choice.agent !== from.choice.agent) return 'Loading the agent…'
  if (next.choice.map !== from.choice.map) return 'Loading the map…'
  // The same request again: a live float or seed the viewer didn't draw, loaded instead.
  return 'Loading 3D view…'
}

/** A wear or pattern change: drawn in about 0.4 s, so its loader waits longer before showing. */
const isLookText = (text: string) => text === WEAR_TEXT || text === PATTERN_TEXT

/** The page's hold on an attempt: draw another target over the last frame (the playground). */
export interface BodyHandle {
  show(target: ViewTarget): void
  /** A float or seed while the visitor drags: drawn live when the viewer can, else nothing (the
   * change comes through `show` when the drag ends). */
  preview(target: ViewTarget): void
}

export interface BodyProps extends ShellProps {
  /** What the attempt opens with; a later one comes through `show`. */
  target: ViewTarget
  onLoaded?: OnViewerLoaded
  /** A target was drawn (the first, or one shown later). */
  onDrawn?(target: ViewTarget): void
  /** Over the view: the playground's pickers. */
  overlay?: ReactNode
  /** Above the controls: the playground's glove and knife choices, enabled when a choice can load,
   * whether the change loading is only a float or seed, and whether floats and seeds are drawn
   * live (the viewer lists `look`). */
  chooser?(enabled: boolean, lookLoading: boolean, live: boolean): ReactNode
  /** The text for items the viewer can't draw, instead of the combo's. */
  cannotDrawText?: string
  /** Under the page's own loader until the first frame (the playground's teaser): the first
   * frame shows at once, with no fade. */
  covered?: boolean
  ref?: Ref<BodyHandle>
}

/** A change that has been drawn, its loader fading out. */
interface Leaving {
  target: ViewTarget
  text: string
  progress: { loaded: number; total: number }
}

/** One attempt: its iframe, the loader over it until drawn, the messages, and the controls. */
export function WindowBody({
  target,
  active,
  inline,
  inspectRef,
  listOpenRef,
  onClose,
  onLoaded,
  onDrawn,
  overlay,
  chooser,
  cannotDrawText,
  covered = false,
  ref,
}: BodyProps) {
  const [state, dispatch] = useViewerState()
  // The attempt opens with its target, the visit's map and the window's agent: a combo's own until
  // another is drawn; the playground's is the visit's. Later changes go by message.
  const [opened] = useState<Request>(() => ({
    target,
    choice: isCombo(target) ? { ...state.choice, agent: windowAgent(target, active) } : state.choice,
  }))
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null)
  const [actions, setActions] = useState<Action[] | null>(null)
  const [drawn, setDrawn] = useState<Request>(opened)
  const [pending, setPending] = useState<Request | null>(null)
  const [changeProgress, setChangeProgress] = useState({ loaded: 0, total: 0 })
  const [notice, setNotice] = useState<Notice | null>(null)
  const [fading, setFading] = useState(false)
  // Each change's loader is its own, with its own bar; a drawn change's fades out.
  const [changes, setChanges] = useState(0)
  const [leaving, setLeaving] = useState<Leaving | null>(null)
  // The load the viewer works on.
  const requested = useRef<Request>(opened)
  const viewer = useRef<ViewerCommands>(null)
  const [hints] = useState(() => !touchFirst())

  const { comboId, attempt, phase } = active
  const viewing = phase === 'loading' || phase === 'loaded'
  const live = capabilities?.features.has('look') ?? false
  const enabled = phase === 'loaded' && pending === null
  const at = { comboId, attempt }
  const shown = pending ?? drawn
  const name = drawn.target.name

  useEffect(() => {
    if (!fading) return
    const timer = setTimeout(() => setFading(false), FADE_MS)
    return () => clearTimeout(timer)
  }, [fading])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setLeaving(null), FADE_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  useEffect(() => {
    inspectRef.current = enabled ? () => viewer.current?.play('inspect') : null
    return () => {
      inspectRef.current = null
    }
  })

  const load = (next: Request) => {
    requested.current = next
    viewer.current?.load(fieldsLoad(next.target.fields, next.choice))
  }

  /** A load over the last frame, with its loader. */
  const begin = (next: Request) => {
    setNotice(null)
    setPending(next)
    setLeaving(null)
    setChanges((count) => count + 1)
    setChangeProgress({ loaded: 0, total: 0 })
    load(next)
  }

  const change = (next: Request) => {
    // What the viewer was asked for last: the drawn request, or the latest live float or seed.
    if (pending === null && sameRequest(next, requested.current)) return
    if (pending && sameRequest(next, pending)) return
    begin(next)
  }

  /** Whether a request is drawn live: only floats or seeds differ from the one asked for, with the
   * combo drawn and nothing loading, and a viewer that can. */
  const asLook = (next: Request) => live && phase === 'loaded' && pending === null && onlyLook(next, requested.current)

  /** Sends the floats and seeds that differ from what the viewer was asked for last. */
  const sendLook = (next: Request) => {
    const look = lookFields(next.target, requested.current.target)
    requested.current = next
    if (Object.keys(look).length > 0) viewer.current?.setLook(look)
  }

  useImperativeHandle(ref, () => ({
    show: (target) => {
      const next = { target, choice: requested.current.choice }
      if (!asLook(next)) return change({ target, choice: drawn.choice })
      sendLook(next)
      setDrawn(next)
    },
    preview: (target) => {
      const next = { target, choice: requested.current.choice }
      if (asLook(next)) sendLook(next)
    },
  }))

  /** A map or agent the visitor picked was drawn. The default ones are picked as null. */
  const countPick = (picked: 'map' | 'agent', { map, agent }: Choice) => {
    const id = picked === 'map' ? (map ?? capabilities?.defaultMap) : (agent ?? capabilities?.defaultAgent)
    if (id != null) count(picked === 'map' ? 'map_pick' : 'agent_pick', String(id))
  }

  const handlers: ViewerHandlers = {
    onReady: (found, webgl2) => {
      if (!webgl2) return dispatch({ type: 'fail', ...at, failure: failureFor('no-webgl2', false) })
      setCapabilities(found)
    },
    onProgress: (loaded, total) => {
      if (phase === 'loading') dispatch({ type: 'progress', ...at, loaded, total })
      else setChangeProgress({ loaded, total })
    },
    onLoaded: ({ ms, first, actions: built }) => {
      const { picked, ...now } = requested.current
      // Counted once: a reload after a lost GPU context draws the same request again.
      requested.current = now
      if (picked) countPick(picked, now.choice)
      setActions(built)
      setDrawn(now)
      setPending(null)
      if (phase === 'loaded' && pending && !prefersReducedMotion()) {
        setLeaving({ target: now.target, text: pendingText, progress: changeProgress })
      }
      const { map, agent } = now.choice
      if (!isCombo(now.target)) {
        if (!sameChoice(now.choice, state.choice)) dispatch({ type: 'choose', choice: now.choice })
      } else {
        if (map !== state.choice.map) dispatch({ type: 'choose', choice: { ...state.choice, map } })
        if (agent !== windowAgent(now.target, active)) dispatch({ type: 'agent', comboId, agent })
      }
      if (phase === 'loading') {
        dispatch({ type: 'loaded', ...at })
        if (!prefersReducedMotion() && !covered) setFading(true)
      }
      if (first) onLoaded?.({ comboId, ms })
      onDrawn?.(now.target)
    },
    onRecovering: () => dispatch({ type: 'recovering', ...at }),
    onError: (code, retryable, kept) => {
      const asked = requested.current
      const unavailable = unavailableText(code)
      const field = code === 'unknown-agent' ? 'agent' : 'map'
      if (unavailable && asked.choice[field] !== null) {
        const own = field === 'agent' && isCombo(asked.target) ? asked.target.agent : null
        // The combo's own agent, not a pick: draw the viewer's default, and say nothing.
        const ownRefused = own !== null && own === asked.choice.agent && !active.ownRefused
        // A refused pick goes back to the combo's agent, else, as a refused map, to the default.
        const instead = ownRefused || active.ownRefused ? null : own
        const fallback: Request = { target: asked.target, choice: { ...asked.choice, [field]: instead } }
        if (ownRefused) dispatch({ type: 'agent', comboId, agent: null, ownRefused: true })
        else {
          if (field === 'map' || !isCombo(asked.target)) {
            dispatch({ type: 'choose', choice: { ...state.choice, [field]: null } })
          }
          setNotice({ text: unavailable, retry: null })
        }
        if (phase === 'loaded') setPending(fallback)
        return load(fallback)
      }
      if (kept && phase === 'loaded') {
        requested.current = drawn
        setPending(null)
        const what = !sameTarget(asked.target, drawn.target)
          ? 'pair'
          : asked.choice.agent !== drawn.choice.agent
            ? 'agent'
            : 'map'
        return setNotice({ text: `That ${what} couldn't be loaded.`, retry: asked })
      }
      const failure = failureFor(code, retryable)
      dispatch({
        type: 'fail',
        ...at,
        failure: cannotDrawText && failure.kind === 'cannot-draw' ? { ...failure, text: cannotDrawText } : failure,
        drawKey: asked.target.key,
      })
    },
    // A live float or seed the viewer refused or didn't answer: load the looks asked for instead.
    onLookFailed: () => {
      if (phase === 'loaded' && pending === null) begin(requested.current)
    },
    onKey: (key) => {
      // In full screen the browser takes Escape first; a forwarded one does not close, nor does
      // one in the page.
      if (key === 'Escape' && !document.fullscreenElement && !inline) onClose()
    },
  }

  /** Whether a press on the view may play: one with a list or a picker open only closes it. */
  const touchPlays = () => {
    if (listOpenRef.current) {
      // The list closes when it loses the focus, which a touch alone doesn't always take.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      return false
    }
    return enabled && !overlay
  }
  const playTouch = (action: Action) => {
    if (enabled && offersAction(action, capabilities, actions)) viewer.current?.play(action)
  }

  const pendingText = pending ? changeText(pending, drawn) : ''
  const announcement =
    phase === 'loading'
      ? 'Loading 3D view'
      : phase === 'loaded'
        ? (notice?.text ?? '3D view ready')
        : phase === 'error'
          ? (active.failure?.text ?? '')
          : ''

  return (
    <>
      <div className={viewClass(inline)}>
        <div className={inline ? VIEW_CONTENTS : 'contents'}>
          {viewing && (
            <ComboViewer
              ref={viewer}
              src={fieldsUrl(VIEWER_ORIGIN, opened.target.fields, opened.choice)}
              title={`${name} in 3D`}
              handlers={handlers}
            />
          )}
          {viewing && <TouchCover enabled={touchPlays} onPlay={playTouch} />}
          {(phase === 'warning' || phase === 'loading' || fading) && (
            <div
              data-screenshot
              aria-hidden={phase === 'loaded' || undefined}
              className={`absolute inset-0 overflow-hidden bg-background ${phase === 'loaded' ? 'opacity-0 transition-opacity duration-200' : ''}`}
            >
              <LoadingLayer target={shown.target}>
                {phase === 'warning' ? (
                  <Warning
                    dataWarning={active.dataWarning}
                    onLoad={() => dispatch({ type: 'confirm', comboId })}
                    onCancel={onClose}
                  />
                ) : (
                  <LoadingBar
                    {...active.progress}
                    text="Loading 3D view…"
                    done={phase === 'loaded'}
                    className={BAR_WIDTH}
                  />
                )}
              </LoadingLayer>
            </div>
          )}
          {phase === 'error' && (
            <div data-screenshot className="absolute inset-0">
              {shown.target.picture(shown.target.name, SIZES)}
            </div>
          )}
          {phase === 'loaded' && (pending || leaving) && (
            <ChangeLoader
              key={changes}
              target={pending ? pending.target : leaving!.target}
              text={pending ? pendingText : leaving!.text}
              progress={pending ? changeProgress : leaving!.progress}
              leaving={!pending}
              slow={isLookText(pending ? pendingText : leaving!.text)}
            />
          )}
          {phase === 'error' && active.failure && (
            <Strip
              text={active.failure.text}
              onRetry={active.failure.retryable ? () => dispatch({ type: 'retry', comboId }) : undefined}
              focus
            />
          )}
          {phase === 'loaded' && !pending && notice && (
            <Strip
              text={notice.text}
              onRetry={notice.retry ? () => change(notice.retry!) : undefined}
              onDismiss={() => setNotice(null)}
            />
          )}
          <span role="status" className="sr-only">
            {announcement}
          </span>
        </div>
        {overlay}
      </div>
      <div className={inline ? '' : 'px-3 pt-2 pb-3 roomy:p-0'}>
        {chooser?.(enabled || phase === 'error', phase === 'loaded' && pending !== null && isLookText(pendingText), live)}
        <ViewerControls
          capabilities={capabilities}
          actions={actions}
          enabled={enabled}
          hints={hints}
          drawn={shown.choice}
          onPlay={(action) => viewer.current?.play(action)}
          onMap={(map) => change({ ...drawn, choice: { ...drawn.choice, map }, picked: 'map' })}
          onAgent={(agent) => change({ ...drawn, choice: { ...drawn.choice, agent }, picked: 'agent' })}
          onListOpen={(open) => {
            listOpenRef.current = open
          }}
        />
      </div>
    </>
  )
}

/** A change loading over the last frame: the frame darkened, not blurred (the 3D view is drawing
 * under it), and the centre of what is coming. It shows 250 ms after the change starts (600 ms for
 * a float or seed, `slow`), fading in over 150 ms (at once with reduced motion); once drawn it
 * fades out over 200 ms. */
function ChangeLoader({
  target,
  text,
  progress,
  leaving,
  slow,
}: {
  target: ViewTarget
  text: string
  progress: { loaded: number; total: number }
  leaving: boolean
  slow: boolean
}) {
  // Whole class names, so the build keeps them.
  const [appear] = useState(() =>
    prefersReducedMotion()
      ? slow
        ? '[animation:change-loader-in_0s_600ms_both]'
        : '[animation:change-loader-in_0s_250ms_both]'
      : slow
        ? '[animation:change-loader-in_150ms_ease-out_600ms_both]'
        : '[animation:change-loader-in_150ms_ease-out_250ms_both]',
  )
  return (
    <div
      data-change-loader
      aria-hidden={leaving || undefined}
      className={`absolute inset-0 bg-black/55 ${leaving ? 'opacity-0 transition-opacity duration-200' : appear}`}
    >
      <Centre target={target}>
        <LoadingBar {...progress} text={text} done={leaving} className={BAR_WIDTH} />
      </Centre>
    </div>
  )
}

/** Before loading, in the loader's centre: the download warning when saving data, or only a click for a
 * window opened from its address. */
function Warning({
  dataWarning,
  onLoad,
  onCancel,
}: {
  dataWarning: boolean
  onLoad(): void
  onCancel(): void
}) {
  return (
    <div className="flex flex-col items-center gap-2 roomy:gap-3">
      {dataWarning && (
        <p className="max-w-sm text-white/90 text-xs roomy:text-base short:text-xs">
          The 3D view downloads about 34 MB.
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onLoad}
          className="min-h-11 roomy:min-h-9 px-4 rounded-lg bg-white/20 text-white text-sm hover:bg-white/30 focus-visible:bg-white/30 cursor-pointer"
        >
          Load 3D view
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 roomy:min-h-9 px-4 rounded-lg text-white/80 text-sm hover:text-white focus-visible:text-white cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

/** A failure or a note: the page's own text, "Try again" when it may help, and Dismiss for a
 * note. `focus`: takes the focus when shown (a failure). */
function Strip({
  text,
  onRetry,
  onDismiss,
  focus = false,
}: {
  text: string
  onRetry?: () => void
  onDismiss?: () => void
  focus?: boolean
}) {
  const retry = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (focus) retry.current?.focus({ preventScroll: true })
  }, [focus])
  return (
    <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 p-2 roomy:p-3 bg-black/70">
      <p className="flex-1 text-white text-xs roomy:text-sm">{text}</p>
      {onRetry && (
        <button
          ref={retry}
          type="button"
          onClick={onRetry}
          className="min-h-11 roomy:min-h-8 px-3 rounded-md bg-white/15 text-white text-xs roomy:text-sm hover:bg-white/25 focus-visible:bg-white/25 cursor-pointer"
        >
          Try again
        </button>
      )}
      {onDismiss && (
        <button type="button" aria-label="Dismiss" title="Dismiss" onClick={onDismiss} className={HEADER_BUTTON}>
          <X aria-hidden className="w-4 h-4" />
        </button>
      )}
    </div>
  )
}
