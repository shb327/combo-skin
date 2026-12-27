/** Whether the site is on a phone held upright, for the 3D window's rotate screen (spec 043). */
import { useSyncExternalStore } from 'react'

/** A touch-first device held upright, narrower than a tablet. */
const UPRIGHT_PHONE = '(hover: none) and (pointer: coarse) and (orientation: portrait) and (max-width: 767px)'

const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia(UPRIGHT_PHONE) : null)

function subscribe(onChange: () => void) {
  const list = query()
  list?.addEventListener('change', onChange)
  return () => list?.removeEventListener('change', onChange)
}

/** Whether the device is a phone held upright, followed as it turns. */
export const useUprightPhone = () => useSyncExternalStore(subscribe, () => query()?.matches ?? false)
