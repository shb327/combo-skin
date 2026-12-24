/** Reading requests and answering them. */
import { isObject } from './kinds.js'

/** Why a request is refused: its status and the body's `error`. */
export class Refusal extends Error {
  constructor(status, error, more = {}) {
    super(error)
    this.status = status
    this.body = { error, ...more }
  }
}

export function answer(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** The body as JSON, read only up to the limit in bytes. */
export async function json(request, limit) {
  const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') throw new Refusal(415, 'unsupported_media_type')
  const chunks = []
  let size = 0
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength
    if (size > limit) throw new Refusal(413, 'too_large')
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

/** Only a page of the site. */
export function checkSite(request, env) {
  if (request.headers.get('Origin') !== env.SITE_ORIGIN) throw new Refusal(403, 'origin_not_allowed')
}

async function sameToken(sent, token) {
  const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return crypto.subtle.timingSafeEqual(await digest(sent), await digest(token))
}

/** Only the collector: the token, and never from a page. */
export async function checkCollector(request, env) {
  if (request.headers.has('Origin')) throw new Refusal(403, 'origin_not_allowed')
  const [scheme, sent = ''] = (request.headers.get('Authorization') ?? '').split(' ')
  if (scheme !== 'Bearer' || !(await sameToken(sent, env.COLLECT_TOKEN))) {
    throw new Refusal(401, 'not_authenticated')
  }
}
