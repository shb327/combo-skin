/** What can be sent, and the checks of each kind. A kind takes the request's fields and gives
 * the `body` to store and the names of the fields that are wrong. Another form adds its own. */

const MAX_DESCRIPTION = 4000
const MAX_CONTACT = 200
const MAX_BROWSER = 400
const MAX_PIXELS = 100_000
const MAX_SCALE = 10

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

function description(value) {
  const text = typeof value === 'string' ? clean(value) : ''
  return visible(text) && size(text) <= MAX_DESCRIPTION ? text : undefined
}

/** One line, or null without one. */
function contact(value) {
  if (value === undefined) return null
  if (typeof value !== 'string') return undefined
  const text = clean(value)
  if (size(text) > MAX_CONTACT || /[\n\t]/.test(text)) return undefined
  return visible(text) ? text : null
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

function bug(fields, request) {
  const { description: text, contact: reach, screen, window, ...others } = fields
  const browser = clean(request.headers.get('User-Agent') ?? '')
  const body = {
    description: description(text),
    contact: contact(reach),
    browser: [...browser].slice(0, MAX_BROWSER).join(''),
    screen: pixels(screen, { scale: true }),
    window: pixels(window),
  }
  const wrong = Object.keys(body).filter((name) => body[name] === undefined)
  // A few names are enough to find the mistake; they're as long as the sender made them.
  const unknown = Object.keys(others).slice(0, 5).map((name) => name.slice(0, 40))
  return { body, invalid: [...wrong, ...unknown] }
}

export const KINDS = new Map([['bug', bug]])
