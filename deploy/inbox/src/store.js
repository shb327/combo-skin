/** The inbox's D1 tables (`migrations/`). */

const HOUR = 3600
const DAY = 24 * HOUR
// The limits hold for each kind apart: one form never uses up the other's.
const PER_VISITOR = { bug: 5, combo: 10 } // an hour
const PER_DAY = 100
const WAITING = 1000
const KEPT = 90 * DAY
const PAGE = 50
export const MAX_REMOVE = 50

/** Which of the visitors' limits is reached, and whether the id is stored already. Reads a few
 * index rows only: a program that goes on asking must not use up the day's reads. */
async function reached(db, { id, kind, visitor, now }) {
  const found = await db
    .prepare(
      `SELECT (SELECT count(*) FROM submissions WHERE id = ?1) AS stored,
              (SELECT count(*) FROM attempts WHERE kind = ?4 AND visitor = ?2 AND at > ?3 - ${HOUR}) AS visitor,
              (SELECT count(*) FROM attempts WHERE kind = ?4 AND at > ?3 - ${DAY}) AS day`,
    )
    .bind(id, visitor, now, kind)
    .first()
  if (found.stored > 0) return 'stored'
  if (found.visitor >= PER_VISITOR[kind]) return 'visitor_limit'
  return found.day >= PER_DAY ? 'daily_limit' : null
}

/** Stores a submission and counts it, both or neither. Returns the limit that refused it, or
 * null when it's stored, now or before. The limits are part of the insert, so submissions that
 * arrive together can't pass one between them. */
export async function store(db, submission) {
  const { id, kind, body, visitor, now } = submission
  let limit = await reached(db, submission)
  if (limit === null) {
    const [inserted] = await db.batch([
      db
        .prepare(
          `INSERT INTO submissions (id, kind, body, received_at)
           SELECT ?3, ?4, ?5, ?2
           WHERE (SELECT count(*) FROM attempts WHERE kind = ?4 AND visitor = ?1 AND at > ?2 - ${HOUR}) < ${PER_VISITOR[kind]}
             AND (SELECT count(*) FROM attempts WHERE kind = ?4 AND at > ?2 - ${DAY}) < ${PER_DAY}
             AND (SELECT count(*) FROM submissions WHERE kind = ?4) < ${WAITING}
           ON CONFLICT (id) DO NOTHING`,
        )
        .bind(visitor, now, id, kind, JSON.stringify(body)),
      db
        .prepare('INSERT INTO attempts (visitor, at, kind) SELECT ?1, ?2, ?3 WHERE changes() = 1')
        .bind(visitor, now, kind),
    ])
    if (inserted.meta.changes > 0) return null
    // Another one took the last place meanwhile, or the inbox is full.
    limit = (await reached(db, submission)) ?? 'inbox_full'
  }
  return limit === 'stored' ? null : limit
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
