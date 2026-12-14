/** What can be sent, and the checks of each kind. A kind takes the request's fields and gives
 * the `body` to store and the names of the fields that are wrong. Another form adds its own. */

const MAX_DESCRIPTION = 4000
const MAX_CONTACT = 200
const MAX_BROWSER = 400
const MAX_PIXELS = 100_000
const MAX_SCALE = 10
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Text without control characters but tabs and line breaks, trimmed, and valid Unicode. */
function clean(text) {
  return text
    .toWellFormed()
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n\t]/gu, '')
    .trim()
}

/** Characters, not UTF-16 units: an emoji is one. */
const size = (text) => [...text].length

/** Something to read in it, not only spaces and invisible characters. */
const visible = (text) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)

/** Text of up to `most` characters, or null without any. */
function optional(value, most) {
  if (value === undefined) return null
  if (typeof value !== 'string') return undefined
  const text = clean(value)
  if (size(text) > most) return undefined
  return visible(text) ? text : null
}

/** One line, or null without one. */
function contact(value) {
  const text = optional(value, MAX_CONTACT)
  return text && /[\n\t]/.test(text) ? undefined : text
}

/** A finish of the catalog by its slugs, `{type, finish}`. Only their form is checked: the catalog
 * isn't here. */
function finish(value) {
  if (!isObject(value)) return undefined
  const { type, finish: name, ...others } = value
  if (Object.keys(others).length > 0) return undefined
  return [type, name].every((slug) => typeof slug === 'string' && SLUG.test(slug)) ? { type, finish: name } : undefined
}

/** `{width, height}` in whole pixels, with a `scale` where one is allowed; null when left out. */
function pixels(value, { scale = false } = {}) {
  if (value === undefined) return null
  if (!isObject(value)) return undefined
  const { width, height, scale: ratio, ...others } = value
  if (Object.keys(others).length > 0) return undefined
  if (![width, height].every((n) => Number.isInteger(n) && n >= 0 && n <= MAX_PIXELS)) return undefined
  if (ratio === undefined) return { width, height }
  if (!scale || typeof ratio !== 'number' || ratio < 0 || ratio > MAX_SCALE) return undefined
  return { width, height, scale: ratio }
}

/** The body, and the names of its fields that are wrong and of those no one asked for. */
function checked(body, others) {
  const wrong = Object.keys(body).filter((name) => body[name] === undefined)
  // A few names are enough to find the mistake; they're as long as the sender made them.
  const unknown = Object.keys(others).slice(0, 5).map((name) => name.slice(0, 40))
  return { body, invalid: [...wrong, ...unknown] }
}

function bug(fields, request) {
  const { description, contact: reach, screen, window, ...others } = fields
  const browser = clean(request.headers.get('User-Agent') ?? '')
  const body = {
    // Required.
    description: optional(description, MAX_DESCRIPTION) ?? undefined,
    contact: contact(reach),
    browser: [...browser].slice(0, MAX_BROWSER).join(''),
    screen: pixels(screen, { scale: true }),
    window: pixels(window),
  }
  return checked(body, others)
}

/** A suggested pair (spec 039). Nothing of the browser is kept with it. */
function combo(fields) {
  const { gloves, knife, description, contact: reach, ...others } = fields
  const body = {
    gloves: finish(gloves),
    knife: finish(knife),
    description: optional(description, MAX_DESCRIPTION),
    contact: contact(reach),
  }
  return checked(body, others)
}

export const KINDS = new Map([
  ['bug', bug],
  ['combo', combo],
])
