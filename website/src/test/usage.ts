/** Test helpers for the usage counts (spec 041): a site that counts, and what it sent. */
import { act } from '@testing-library/react'
import { vi } from 'vitest'

export type Sent = [event: string, target?: string]

export function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

const read = (blob: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.readAsText(blob)
  })

/** Makes the page the live site, and records what it sends. */
export function countingSite() {
  vi.stubEnv('VITE_SITE_ORIGIN', window.location.origin)
  const beacon = vi.fn<(url: string, body: Blob) => boolean>(() => true)
  Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true })
  const bodies = () => Promise.all(beacon.mock.calls.map(([, body]) => read(body)))
  return {
    beacon,
    bodies,
    /** Everything counted so far: leaves the page and comes back. */
    async events(): Promise<Sent[]> {
      setVisibility('hidden')
      setVisibility('visible')
      return (await bodies()).flatMap((body) => (JSON.parse(body) as { events: Sent[] }).events)
    },
  }
}

/** Undoes all of it, and drops what still waits. */
export function forgetUsage() {
  Object.defineProperty(navigator, 'sendBeacon', { value: undefined, configurable: true })
  setVisibility('hidden')
  delete (document as unknown as Record<string, unknown>).visibilityState
  for (const name of ['sendBeacon', 'webdriver', 'globalPrivacyControl']) {
    delete (navigator as unknown as Record<string, unknown>)[name]
  }
}

/** An IntersectionObserver the test moves by hand. */
export function stubIntersections() {
  const observers: { callback: IntersectionObserverCallback; elements: Set<Element> }[] = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private own
      constructor(callback: IntersectionObserverCallback) {
        this.own = { callback, elements: new Set<Element>() }
        observers.push(this.own)
      }
      observe(element: Element) {
        this.own.elements.add(element)
      }
      unobserve(element: Element) {
        this.own.elements.delete(element)
      }
      disconnect() {
        this.own.elements.clear()
      }
    },
  )
  return {
    /** Shows this share of an element. */
    show(element: Element, intersectionRatio: number) {
      act(() => {
        for (const { callback, elements } of observers) {
          if (!elements.has(element)) continue
          const entry = { target: element, intersectionRatio, isIntersecting: intersectionRatio > 0 }
          callback([entry as unknown as IntersectionObserverEntry], null as never)
        }
      })
    },
  }
}
