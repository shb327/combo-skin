/** What a finish's page counts by being looked at: itself, and each combo card (spec 041). */
import { useEffect, useRef, type RefObject } from 'react'
import type { PublicCombo } from '@/api/client'
import { count, type FinishTarget } from './count'

/** How long at least half of a card has to be in view. */
const LOOK_MS = 1000

/** One view each time the page is opened; opened in a background tab, once it's looked at. */
export function useItemView(finish: FinishTarget) {
  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== 'visible') return
      document.removeEventListener('visibilitychange', look)
      count('item_view', finish)
    }
    document.addEventListener('visibilitychange', look)
    look()
    return () => document.removeEventListener('visibilitychange', look)
  }, [finish])
}

/** One view for each card (an element with its combo's id) that was looked at, once each time the
 * page is opened. */
export function useComboViews(grid: RefObject<HTMLElement | null>, combos: PublicCombo[] | undefined) {
  const counted = useRef(new Set<string>())
  useEffect(() => {
    if (!grid.current || !combos || typeof IntersectionObserver !== 'function') return
    const seen = counted.current
    const inView = new Set<string>()
    const timers = new Map<string, ReturnType<typeof setTimeout>>()
    const start = (id: string) => {
      if (seen.has(id) || timers.has(id) || document.visibilityState !== 'visible') return
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id)
          seen.add(id)
          count('combo_view', id)
        }, LOOK_MS),
      )
    }
    const stop = (id: string) => {
      clearTimeout(timers.get(id))
      timers.delete(id)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, intersectionRatio } of entries) {
          if (intersectionRatio >= 0.5) {
            inView.add(target.id)
            start(target.id)
          } else {
            inView.delete(target.id)
            stop(target.id)
          }
        }
      },
      { threshold: 0.5 },
    )
    for (const card of grid.current.children) observer.observe(card)
    const onVisibility = () => inView.forEach(document.visibilityState === 'visible' ? start : stop)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      timers.forEach(clearTimeout)
    }
  }, [grid, combos])
}
