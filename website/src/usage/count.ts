/** Usage counts (spec 041): how often things on the site are used, never by whom. An event is its
 * name and target, nothing else. Events wait in the page's memory and go to the site's own Worker
 * together when the page is hidden; the Worker adds them to daily totals. Nothing is kept in the
 * browser, and what can't be sent is dropped. */

/** A finish as the counts name it: `glove/sport/vice`. */
export type FinishTarget = `${'glove' | 'knife'}/${string}/${string}`

interface Targets {
  item_view: [finish: FinishTarget]
  combo_view: [combo: string]
  view_3d: [combo: string]
  map_pick: [map: string]
  agent_pick: [defIndex: string]
  playground_open: []
  playground_pick: [finish: FinishTarget]
  search: []
}

const ROUTE = '/api/counts'
/** The most the Worker takes in one request. */
const MOST = 50

let waiting: [event: string, ...target: string[]][] = []
let listening = false

/** Only on the site the page was built for, seen by a person who didn't ask to be left out. */
const counting = () =>
  import.meta.env.VITE_SITE_ORIGIN === window.location.origin &&
  document.visibilityState === 'visible' &&
  navigator.webdriver !== true &&
  (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl !== true

function send() {
  if (waiting.length === 0) return
  const body = JSON.stringify({ events: waiting })
  waiting = []
  try {
    navigator.sendBeacon(ROUTE, new Blob([body], { type: 'application/json' }))
  } catch {
    // Missing or blocked: a lost count isn't worth a word.
  }
}

export function count<Event extends keyof Targets>(event: Event, ...target: Targets[Event]) {
  if (!counting()) return
  if (!listening) {
    listening = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') send()
    })
    window.addEventListener('pagehide', send)
  }
  waiting.push([event, ...target])
  if (waiting.length >= MOST) send()
}
