/** Usage counts (spec 041): daily totals of what is opened on the site, and nothing about who
 * opened it. A request's events are added to their totals and forgotten. */
import { Refusal, answer, checkCollector, checkSite, json } from './http.js'

const MAX_BODY = 8 * 1024
const MAX_EVENTS = 50
const HOUR = 3_600_000
const DAY = 24 * HOUR
// The database's daily limits are the whole account's, so counting stops well before them.
const WRITTEN = 70_000
const TOTALS = 10_000
const REMOVED = 20_000
const KEPT = 90 // days
const PAGE = 1000

const FINISH = /^(glove|knife)\/[a-z0-9-]{1,64}\/[a-z0-9-]{1,64}$/
const COMBO = /^[0-9a-z]{12}$/
/** The form of each event's target, or null for an event without one. The collector checks that
 * the target exists. */
const TARGETS = new Map([
  ['item_view', FINISH],
  ['combo_view', COMBO],
  ['view_3d', COMBO],
  ['map_pick', /^[a-z0-9_]{1,32}$/],
  ['agent_pick', /^[1-9][0-9]{0,5}$/],
  ['playground_open', null],
  ['playground_pick', FINISH],
  ['search', null],
])
// Cubot makes phones.
const AUTOMATED = /(?<!cu)bot\b|crawl|spider|headless/i
const AFTER = /^([a-z0-9_]{1,32}),([a-z0-9_/-]{0,140})$/

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10)

function isDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const ms = Date.parse(day)
  return !Number.isNaN(ms) && dayOf(ms) === day
}

/** Whether nothing can be added to a day any more: a request from before midnight can still be
 * on its way for a while. */
const isOver = (day, now) => now >= Date.parse(day) + DAY + HOUR

function isEvent(event) {
  if (!Array.isArray(event) || !TARGETS.has(event[0])) return false
  const form = TARGETS.get(event[0])
  if (form === null) return event.length === 1
  return event.length === 2 && typeof event[1] === 'string' && form.test(event[1])
}

/** The events of a request as `[event, target]`, each once. */
function distinct({ events, ...rest }) {
  const valid =
    Object.keys(rest).length === 0 &&
    Array.isArray(events) &&
    events.length > 0 &&
    events.length <= MAX_EVENTS &&
    events.every(isEvent)
  if (!valid) throw new Refusal(422, 'invalid')
  return [...new Map(events.map(([event, target = '']) => [`${event},${target}`, [event, target]])).values()]
}

// How many of a request's events have a total on the day already.
const KNOWN = `(SELECT count(*) FROM json_each(?2) AS sent CROSS JOIN counts
  WHERE counts.day = ?1 AND counts.event = sent.value ->> 0 AND counts.target = sent.value ->> 1)`

/** Adds 1 to each event's total of the day. Returns false once the day is full. */
async function add(db, day, events) {
  const sent = JSON.stringify(events)
  const used = await db
    .prepare(`SELECT written, totals, is_full, ${KNOWN} AS known FROM count_days WHERE day = ?1`)
    .bind(day, sent)
    .first()
  if (used?.is_full) return false
  const writes = events.length + 1
  if (used && (used.written + writes > WRITTEN || used.totals + events.length - used.known > TOTALS)) {
    await db.prepare('UPDATE count_days SET is_full = 1 WHERE day = ?1').bind(day).run()
    return false
  }
  await db.batch([
    // First, while the new totals can still be told from the known ones.
    db
      .prepare(
        `INSERT INTO count_days (day, written, totals, removed, is_full)
         VALUES (?1, ?3, ?4 - ${KNOWN}, 0, 0)
         ON CONFLICT (day) DO UPDATE SET written = written + excluded.written, totals = totals + excluded.totals`,
      )
      .bind(day, sent, writes, events.length),
    db
      .prepare(
        `INSERT INTO counts (day, event, target, n)
         SELECT ?1, value ->> 0, value ->> 1, 1 FROM json_each(?2) WHERE true
         ON CONFLICT (day, event, target) DO UPDATE SET n = n + 1`,
      )
      .bind(day, sent),
  ])
  return true
}

/** Removes a day's totals and returns how many there were, or null when that would pass what may
 * be removed in a day. */
async function remove(db, day, today) {
  const { totals, removed } = await db
    .prepare(
      `SELECT coalesce((SELECT totals FROM count_days WHERE day = ?1), 0) AS totals,
              coalesce((SELECT removed FROM count_days WHERE day = ?2), 0) AS removed`,
    )
    .bind(day, today)
    .first()
  if (totals === 0) return 0
  if (removed + totals > REMOVED) return null
  await db.batch([
    db
      .prepare(
        `INSERT INTO count_days (day, written, totals, removed, is_full)
         SELECT ?2, 0, 0, totals, 0 FROM count_days WHERE day = ?1
         ON CONFLICT (day) DO UPDATE SET removed = removed + excluded.removed`,
      )
      .bind(day, today),
    db.prepare('DELETE FROM counts WHERE day = ?1').bind(day),
    db.prepare('DELETE FROM count_days WHERE day = ?1').bind(day),
  ])
  return totals
}

async function receive(request, env) {
  checkSite(request, env)
  // Read here and not kept.
  if (AUTOMATED.test(request.headers.get('User-Agent') ?? '')) throw new Refusal(403, 'automated')
  const events = distinct(await json(request, MAX_BODY))
  if (!(await add(env.DB, dayOf(Date.now()), events))) throw new Refusal(429, 'daily_limit')
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

async function days(db) {
  const now = Date.now()
  // A day on which something was only removed has no totals.
  const { results } = await db.prepare('SELECT day, is_full FROM count_days WHERE totals > 0 ORDER BY day').all()
  return answer(200, {
    days: results.map(({ day, is_full }) => ({ day, over: isOver(day, now), full: is_full === 1 })),
  })
}

async function totals(db, day, after) {
  const place = after === null ? ['', '', ''] : AFTER.exec(after)
  if (!isDay(day) || place === null) throw new Refusal(422, 'invalid')
  const { results } = await db
    .prepare(
      `SELECT event, target, n FROM counts WHERE day = ?1 AND (event, target) > (?2, ?3)
       ORDER BY event, target LIMIT ${PAGE + 1}`,
    )
    .bind(day, place[1], place[2])
    .all()
  return answer(200, {
    counts: results.slice(0, PAGE).map(({ event, target, n }) => [event, target, n]),
    more: results.length > PAGE,
  })
}

async function removeDay(request, db) {
  const { day } = await json(request, MAX_BODY)
  if (!isDay(day)) throw new Refusal(422, 'invalid')
  const now = Date.now()
  if (!isOver(day, now)) throw new Refusal(409, 'not_over')
  const removed = await remove(db, day, dayOf(now))
  if (removed === null) throw new Refusal(429, 'daily_limit')
  return answer(200, { removed })
}

/** What answers a call under `/api/counts`, or null when nothing does. */
export function countsRoute(called) {
  if (called === 'POST /api/counts') return receive
  const collector = (handle) => async (request, env, search) => {
    await checkCollector(request, env)
    return handle(request, env.DB, search)
  }
  if (called === 'GET /api/counts') return collector((_request, db) => days(db))
  if (called === 'POST /api/counts/remove') return collector(removeDay)
  const day = /^GET \/api\/counts\/(\d{4}-\d{2}-\d{2})$/.exec(called)?.[1]
  return day ? collector((_request, db, search) => totals(db, day, search.get('after'))) : null
}

/** Once a day: the days nobody collected. */
export async function purgeCounts(db, now) {
  const { results } = await db
    .prepare('SELECT day, totals FROM count_days WHERE day < ?1 ORDER BY day')
    .bind(dayOf(now - KEPT * DAY))
    .all()
  for (const { day, totals } of results) {
    if (totals === 0) await db.prepare('DELETE FROM count_days WHERE day = ?1').bind(day).run()
    else if ((await remove(db, day, dayOf(now))) === null) return
  }
}
