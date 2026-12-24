/** The inbox (spec 038): takes what visitors send from the site's forms, and the site's usage
 * counts (spec 041), and holds them in D1 until the local API collects them. It runs on the
 * site's own address, `/api/*`, beside the static site. It never logs: what people write must
 * not end up in a log. */
import { countsRoute, purgeCounts } from './counts.js'
import { Refusal, answer, checkCollector, checkSite, json } from './http.js'
import { KINDS } from './kinds.js'
import { MAX_REMOVE, list, purge, remove, store } from './store.js'
import { visitorCode } from './visitor.js'

const MAX_BODY = 32 * 1024
const MIN_TOKEN = 32
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PLACE = /^\d{1,15}$/
const LIMIT_STATUS = { visitor_limit: 429, daily_limit: 429, inbox_full: 503 }

/** A submission from one of the site's forms. */
async function receive(kind, request, env) {
  checkSite(request, env)
  const { id, topic, ...fields } = await json(request, MAX_BODY)
  // Hidden in the form, so only a program fills it in.
  if (topic !== undefined && topic !== '') throw new Refusal(422, 'refused')
  const { body, invalid } = KINDS.get(kind)(fields, request)
  if (typeof id !== 'string' || !ID.test(id)) invalid.unshift('id')
  if (invalid.length > 0) throw new Refusal(422, 'invalid', { fields: invalid })

  const now = new Date()
  const ip = request.headers.get('CF-Connecting-IP') ?? ''
  const visitor = await visitorCode(env.COLLECT_TOKEN, ip, now)
  const limit = await store(env.DB, { id, kind, body, visitor, now: Math.floor(now / 1000) })
  if (limit) throw new Refusal(LIMIT_STATUS[limit], limit)
  return answer(201, { status: 'stored' })
}

async function route(request, env) {
  const { pathname, searchParams } = new URL(request.url)
  const called = `${request.method} ${pathname}`
  const kind = /^POST \/api\/submissions\/([a-z]+)$/.exec(called)?.[1]
  const collects = called === 'GET /api/submissions' || called === 'POST /api/submissions/remove'
  const counts = countsRoute(called)
  if (!collects && !counts && !KINDS.has(kind)) throw new Refusal(404, 'not_found')
  if ((env.COLLECT_TOKEN ?? '').length < MIN_TOKEN) throw new Refusal(503, 'unavailable')
  if (counts) return counts(request, env, searchParams)
  if (!collects) return receive(kind, request, env)

  await checkCollector(request, env)
  if (request.method === 'GET') {
    const after = searchParams.get('after') ?? '0'
    if (!PLACE.test(after)) throw new Refusal(422, 'invalid', { fields: ['after'] })
    return answer(200, await list(env.DB, Number(after)))
  }
  const { ids } = await json(request, MAX_BODY)
  const valid = Array.isArray(ids) && ids.length <= MAX_REMOVE && ids.every((id) => typeof id === 'string' && ID.test(id))
  if (!valid) throw new Refusal(422, 'invalid', { fields: ['ids'] })
  return answer(200, { removed: await remove(env.DB, ids) })
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env)
    } catch (error) {
      if (error instanceof Refusal) return answer(error.status, error.body)
      // The database failed. Not logged: the error can hold what was sent.
      return answer(503, { error: 'unavailable' })
    }
  },

  /** Once a day: what nobody collected, and the limits' old rows. */
  async scheduled(_controller, env) {
    await purge(env.DB, Math.floor(Date.now() / 1000))
    await purgeCounts(env.DB, Date.now())
  },
}
