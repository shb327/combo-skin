/** A page's side of the 3D window: opening it, its address (`?3d=…`), and closing it. The
 * window's code loads on the first open, from the site's own origin.
 *
 * Opening pushes the address as a history entry, so Back closes the window; closing by the
 * window's own controls goes back over that entry, or, for a window opened from its address,
 * replaces the address without it. A page opened with the address shows the window waiting for
 * "Load 3D view": nothing 3D loads before a click. A value the page does not know is dropped.
 *
 * `ViewerHost` is a finish page's: `?3d=<combo id>`, for the combos it lists. The home page's
 * playground uses `WindowHost` without an address (a reload shows its teaser again; an old
 * `?3d=` is dropped), and draws its view in its own section rather than in a window over the
 * page. */
import { lazy, Suspense, useCallback, useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { PublicCombo } from '@/api/client'
import { CloseContext, OpenContext, PARAM, useCloseViewer } from './open'
import { useViewerState } from './state'
import { hasWebGL2, needsDataWarning } from './webgl'
import type { OnViewerLoaded } from './ViewerWindow'

const ViewerWindow = lazy(() => import('./ViewerWindow'))

/** The form of a combo's public id. */
const PUBLIC_ID = /^[0-9a-z]{12}$/

function without(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(PARAM)
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

export function ViewerHost({
  combos,
  onLoaded,
  children,
}: {
  /** The page's combos, once loaded. */
  combos: PublicCombo[] | undefined
  onLoaded?: OnViewerLoaded
  children: ReactNode
}) {
  return (
    <WindowHost
      ready={combos !== undefined}
      idFor={(param) => (PUBLIC_ID.test(param) && combos?.some((c) => c.id === param) ? param : null)}
      paramFor={(id) => id}
      renderWindow={(id) => {
        const combo = combos?.find((c) => c.id === id)
        return combo ? <ComboWindow combo={combo} onLoaded={onLoaded} /> : null
      }}
    >
      {children}
    </WindowHost>
  )
}

function ComboWindow({ combo, onLoaded }: { combo: PublicCombo; onLoaded?: OnViewerLoaded }) {
  return <ViewerWindow combo={combo} onClose={useCloseViewer()} onLoaded={onLoaded} />
}

export function WindowHost({
  ready,
  address = true,
  idFor,
  paramFor,
  renderWindow,
  children,
}: {
  /** Whether the page knows its windows yet (a finish page, once its combos have loaded). */
  ready: boolean
  /** Whether an open window is in the address (`?3d=`); without, opening and closing leave the
   * address alone and every `?3d=` is dropped. */
  address?: boolean
  /** The window a value of `?3d=` opens, or null for one this page does not have. */
  idFor(param: string): string | null
  /** The value of `?3d=` for an open window. */
  paramFor(id: string): string
  /** The open window over the page, or null when it is not this page's. It closes with
   * `useCloseViewer`. Without it, the page draws the open view itself (the playground). */
  renderWindow?(id: string): ReactNode
  children: ReactNode
}) {
  const [state, dispatch] = useViewerState()
  const location = useLocation()
  const navigate = useNavigate()
  const param = new URLSearchParams(location.search).get(PARAM)
  const active = state.active

  const latest = useRef({ state, location, param, idFor, paramFor })
  useEffect(() => {
    latest.current = { state, location, param, idFor, paramFor }
  })

  const open = useCallback(
    (id: string) => {
      const { location: here, paramFor: toParam } = latest.current
      dispatch({ type: 'open', comboId: id, warn: needsDataWarning() })
      if (!address) return
      const params = new URLSearchParams(here.search)
      params.set(PARAM, toParam(id))
      navigate({ search: `?${params}` }, { state: { view3d: id } })
    },
    [dispatch, navigate, address],
  )

  const close = useCallback(() => {
    const { state: now, location: here, param: current, idFor: toId } = latest.current
    const id = now.active?.comboId
    if (!id) return
    dispatch({ type: 'close', comboId: id })
    const pushed = (here.state as { view3d?: string } | null)?.view3d === id
    if (current !== null && toId(current) === id && pushed) navigate(-1)
    else if (current !== null) navigate({ search: without(here.search) }, { replace: true })
  }, [dispatch, navigate])

  // The address changed: Back closed the window, or a page was opened with a window's address.
  const seen = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!ready) return
    const previous = seen.current
    seen.current = param
    if (param === previous) return
    const { state: now, idFor: toId } = latest.current
    if (param === null) {
      if (now.active) dispatch({ type: 'close', comboId: now.active.comboId })
      return
    }
    const id = address ? toId(param) : null
    if (id !== null && now.active?.comboId === id) return
    const drawable = id !== null && hasWebGL2() && !now.noWebGL2 && !now.cannotDraw.has(id)
    if (!drawable) {
      seen.current = null
      navigate({ search: without(location.search) }, { replace: true })
      return
    }
    dispatch({ type: 'open', comboId: id, warn: needsDataWarning(), linked: true })
  }, [param, ready, address, dispatch, navigate, location.search])

  // Leaving the page closes the window.
  useEffect(
    () => () => {
      const id = latest.current.state.active?.comboId
      if (id) dispatch({ type: 'close', comboId: id })
    },
    [dispatch],
  )

  const shown = active && renderWindow ? renderWindow(active.comboId) : null
  return (
    <OpenContext.Provider value={open}>
      <CloseContext.Provider value={close}>
        {children}
        {shown && <Suspense fallback={null}>{shown}</Suspense>}
      </CloseContext.Provider>
    </OpenContext.Provider>
  )
}
