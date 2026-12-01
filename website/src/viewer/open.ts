/** Opening a 3D window (a combo's from its card, the playground's from its button) and closing
 * it, provided by the page's `WindowHost`. */
import { createContext, useContext } from 'react'

/** The query parameter of an open window: `?3d=<combo id>`. */
export const PARAM = '3d'

export const OpenContext = createContext<((comboId: string) => void) | null>(null)

/** Opens a combo's 3D window; null outside a finish page. */
export function useOpenViewer(): ((comboId: string) => void) | null {
  return useContext(OpenContext)
}

export const CloseContext = createContext<(() => void) | null>(null)

/** Closes the open 3D window: its address and the visit's state. */
export function useCloseViewer(): () => void {
  const close = useContext(CloseContext)
  if (!close) throw new Error('useCloseViewer needs the CloseContext of a WindowHost')
  return close
}
