/** The inbox (spec 038): takes what visitors send from the site's forms and holds it in D1 until
 * the local API collects it. It runs on the site's own address, `/api/*`, beside the static
 * site. It never logs: what people write must not end up in a log. */
import { KINDS, isObject } from './kinds.js'
import { MAX_REMOVE, list, purge, remove, store } from './store.js'
import { visitorCode } from './visitor.js'

const MAX_BODY = 32 * 1024
const MIN_TOKEN = 32
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PLACE = /^\d{1,15}$/
const LIMIT_STATUS = { visitor_limit: 429, daily_limit: 429, inbox_full: 503 }

/** Why a request is refused: its status and the body's `error`. */
class Refusal extends Error {
  constructor(status, error, more = {}) {
    super(error)
    this.status = status
    this.body = { error, ...more }
  }
}

function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** The body as JSON, read only up to the limit. */
async function json(request) {
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') throw new Refusal(415, 'unsupported_media_type')
  const chunks = []
  let size = 0
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength
    if (size > MAX_BODY) throw new Refusal(413, 'too_large')
    chunks.push(chunk)
  }
  let body
  try {
    body = JSON.parse(await new Blob(chunks).text())
  } catch {
    throw new Refusal(400, 'invalid_json')
  }
  if (!isObject(body)) throw new Refusal(400, 'invalid_json')
  return body
}

async function sameToken(sent, token) {
  const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return crypto.subtle.timingSafeEqual(await digest(sent), await digest(token))
}

/** Only the collector: the token, and never from a page. */
async function checkCollector(request, env) {
  if (request.headers.has('Origin')) throw new Refusal(403, 'origin_not_allowed')
  const [scheme, sent = ''] = (request.headers.get('Authorization') ?? '').split(' ')
  if (scheme !== 'Bearer' || !(await sameToken(sent, env.COLLECT_TOKEN))) {
    throw new Refusal(401, 'not_authenticated')
  }
}

/** A submission from one of the site's forms. */
async function receive(kind, request, env) {
  if (request.headers.get('Origin') !== env.SITE_ORIGIN) throw new Refusal(403, 'origin_not_allowed')
  const { id, topic, ...fields } = await json(request)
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
  if (!collects && !KINDS.has(kind)) throw new Refusal(404, 'not_found')
  if ((env.COLLECT_TOKEN ?? '').length < MIN_TOKEN) throw new Refusal(503, 'unavailable')
  if (!collects) return receive(kind, request, env)

  await checkCollector(request, env)
  if (request.method === 'GET') {
    const after = searchParams.get('after') ?? '0'
    if (!PLACE.test(after)) throw new Refusal(422, 'invalid', { fields: ['after'] })
    return answer(200, await list(env.DB, Number(after)))
  }
  const { ids } = await json(request)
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
  },
}
