/** The loading bar's share: forward only, held at 95% until the view is drawn. */
const HOLD = 95

/** The bar's share in percent, never below `previous`; null while nothing has finished. */
export function forwardShare(previous: number | null, loaded: number, total: number): number | null {
  if (loaded <= 0 || total <= 0) return previous
  const share = Math.min(HOLD, Math.round((Math.min(loaded, total) / total) * 100))
  return previous === null ? share : Math.max(previous, share)
}
