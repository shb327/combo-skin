/** The inbox's D1 tables (`migrations/`). */

const HOUR = 3600
const DAY = 24 * HOUR
const PER_VISITOR = 5 // an hour
const PER_DAY = 100
const WAITING = 1000
const KEPT = 90 * DAY
const PAGE = 50
export const MAX_REMOVE = 50

/** Stores a submission and counts it, both or neither. Returns the limit that refused it, or
 * null when it's stored, now or before. The limits are part of the insert, so submissions that
 * arrive together can't pass one between them. */
export async function store(db, { id, kind, body, visitor, now }) {
  const counts = `
    (SELECT count(*) FROM attempts WHERE visitor = ?1 AND at > ?2 - ${HOUR}) AS visitor,
    (SELECT count(*) FROM attempts WHERE at > ?2 - ${DAY}) AS day,
    (SELECT count(*) FROM submissions) AS waiting`
  // The last statement sees the insert, so "before" is asked first.
  const [before, , , after] = await db.batch([
    db.prepare(`SELECT ${counts}`).bind(visitor, now),
    db
      .prepare(
        `INSERT INTO submissions (id, kind, body, received_at)
         SELECT ?3, ?4, ?5, ?2 FROM (SELECT ${counts})
         WHERE visitor < ${PER_VISITOR} AND day < ${PER_DAY} AND waiting < ${WAITING}
         ON CONFLICT (id) DO NOTHING`,
      )
      .bind(visitor, now, id, kind, JSON.stringify(body)),
    db.prepare('INSERT INTO attempts (visitor, at) SELECT ?1, ?2 WHERE changes() = 1').bind(visitor, now),
    db.prepare('SELECT count(*) AS stored FROM submissions WHERE id = ?1').bind(id),
  ])
  if (after.results[0].stored === 1) return null
  const found = before.results[0]
  if (found.visitor >= PER_VISITOR) return 'visitor_limit'
  return found.day >= PER_DAY ? 'daily_limit' : 'inbox_full'
}

/** The oldest submissions after a place in the list, and how many wait in all. */
export async function list(db, after) {
  const [page, count] = await db.batch([
    db
      .prepare(`SELECT seq, id, kind, received_at, body FROM submissions WHERE seq > ?1 ORDER BY seq LIMIT ${PAGE}`)
      .bind(after),
    db.prepare('SELECT count(*) AS waiting FROM submissions'),
  ])
  return {
    items: page.results.map((row) => ({
      ...row,
      received_at: new Date(row.received_at * 1000).toISOString().replace('.000Z', 'Z'),
      body: JSON.parse(row.body),
    })),
    waiting: count.results[0].waiting,
  }
}

/** Removes submissions by id, and returns how many were there. */
export async function remove(db, ids) {
  const result = await db
    .prepare('DELETE FROM submissions WHERE id IN (SELECT value FROM json_each(?1))')
    .bind(JSON.stringify(ids))
    .run()
  return result.meta.changes
}

export async function purge(db, now) {
  await db.batch([
    db.prepare('DELETE FROM submissions WHERE received_at < ?1').bind(now - KEPT),
    db.prepare('DELETE FROM attempts WHERE at < ?1').bind(now - DAY),
  ])
}
