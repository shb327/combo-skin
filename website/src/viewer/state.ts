/** Which combo's 3D window is open, and what the visit has learnt: whether the visitor accepted
 * the download, whether the browser can show 3D, which combos the viewer cannot draw, and the map
 * the visitor chose. One window at a time. Held for the app's life (a visit), so it survives moving
 * between finish pages; nothing of it is stored. */
import { createContext, useContext, type Dispatch } from 'react'
import type { Failure } from './messages'
import { DEFAULT_CHOICE, type Choice } from './params'

export type Phase = 'warning' | 'loading' | 'loaded' | 'error'

export interface ActiveView {
  comboId: string
  /** Raised on every open and retry: each attempt is its own iframe. */
  attempt: number
  phase: Phase
  /** In the warning: whether it is about the download (saving data), not only a click to load (a
   * window opened from its address). */
  dataWarning: boolean
  progress: { loaded: number; total: number }
  failure: Failure | null
  /** The agent drawn in a combo's window since it opened (null: the viewer's default), kept over
   * a retry; undefined until one is drawn that isn't the combo's own. */
  agent: number | null | undefined
  /** The viewer refused the combo's own agent: it isn't asked for again. */
  ownRefused: boolean
}

export interface ViewerState {
  active: ActiveView | null
  /** The visitor accepted the download once; later windows open at once. */
  warned: boolean
  /** The viewer reported no WebGL2: no card offers 3D any more. */
  noWebGL2: boolean
  /** Combos the viewer cannot draw. */
  cannotDraw: ReadonlySet<string>
  /** The visitor's map, for every window, and the agent picked in the open playground, for the
   * playground only and until a window opens again: a combo's window opens on the combo's agent,
   * the playground on the viewer's default (spec 040). */
  choice: Choice
}

type Attempt = { comboId: string; attempt: number }

export type ViewerAction =
  /** `linked`: opened from the page's address, so it waits for a click before loading. */
  | { type: 'open'; comboId: string; warn: boolean; linked?: boolean }
  | { type: 'confirm'; comboId: string }
  | { type: 'close'; comboId: string }
  | { type: 'retry'; comboId: string }
  /** After a failure, a new attempt whatever the error: the playground's next pair. */
  | { type: 'restart'; comboId: string }
  | { type: 'choose'; choice: Choice }
  /** The agent of a combo's open window: a pick drawn, or the default for a refused own one. */
  | { type: 'agent'; comboId: string; agent: number | null; ownRefused?: boolean }
  | ({ type: 'progress'; loaded: number; total: number } & Attempt)
  | ({ type: 'loaded' } & Attempt)
  | ({ type: 'recovering' } & Attempt)
  /** `drawKey`: what the viewer cannot draw, when not the window's own combo (a playground pair). */
  | ({ type: 'fail'; failure: Failure; drawKey?: string } & Attempt)

export const INITIAL: ViewerState = {
  active: null,
  warned: false,
  noWebGL2: false,
  cannotDraw: new Set(),
  choice: DEFAULT_CHOICE,
}

const NO_PROGRESS = { loaded: 0, total: 0 }

function current(state: ViewerState, action: { comboId?: string; attempt?: number }): ActiveView | null {
  const active = state.active
  if (!active || active.comboId !== action.comboId) return null
  if (action.attempt !== undefined && action.attempt !== active.attempt) return null
  return active
}

export function viewerReducer(state: ViewerState, action: ViewerAction): ViewerState {
  const active = current(state, action as { comboId?: string; attempt?: number })
  const update = (changes: Partial<ActiveView>) => ({ ...state, active: { ...active!, ...changes } })
  switch (action.type) {
    case 'open': {
      const dataWarning = action.warn && !state.warned
      return {
        ...state,
        choice: { ...state.choice, agent: null },
        active: {
          comboId: action.comboId,
          attempt: (state.active?.attempt ?? 0) + 1,
          phase: dataWarning || action.linked ? 'warning' : 'loading',
          dataWarning,
          progress: NO_PROGRESS,
          failure: null,
          agent: undefined,
          ownRefused: false,
        },
      }
    }
    case 'confirm':
      if (active?.phase !== 'warning') return state
      return { ...update({ phase: 'loading' }), warned: state.warned || active.dataWarning }
    case 'close':
      if (!active) return state
      return { ...state, active: null }
    case 'retry':
      if (active?.phase !== 'error' || !active.failure?.retryable) return state
      return update({ phase: 'loading', attempt: active.attempt + 1, progress: NO_PROGRESS, failure: null })
    case 'restart':
      if (active?.phase !== 'error') return state
      return update({ phase: 'loading', attempt: active.attempt + 1, progress: NO_PROGRESS, failure: null })
    case 'choose':
      return { ...state, choice: action.choice }
    case 'agent':
      if (!active) return state
      return update({ agent: action.agent, ownRefused: action.ownRefused ?? active.ownRefused })
    case 'progress':
      if (active?.phase !== 'loading') return state
      return update({ progress: { loaded: action.loaded, total: action.total } })
    case 'loaded':
      return active?.phase === 'loading' ? update({ phase: 'loaded' }) : state
    case 'recovering':
      return active?.phase === 'loading' || active?.phase === 'loaded'
        ? update({ phase: 'loading', progress: NO_PROGRESS })
        : state
    case 'fail': {
      if (active?.phase !== 'loading' && active?.phase !== 'loaded') return state
      const { kind } = action.failure
      return {
        ...update({ phase: 'error', failure: action.failure }),
        noWebGL2: state.noWebGL2 || kind === 'no-webgl2',
        cannotDraw:
          kind === 'cannot-draw' ? new Set([...state.cannotDraw, action.drawKey ?? action.comboId]) : state.cannotDraw,
      }
    }
  }
}

/** Provided for the app's life by `Providers.tsx`. */
export const ViewerContext = createContext<[ViewerState, Dispatch<ViewerAction>] | null>(null)

export function useViewerState(): [ViewerState, Dispatch<ViewerAction>] {
  const value = useContext(ViewerContext)
  if (!value) throw new Error('useViewerState needs the ViewerContext of Providers')
  return value
}
