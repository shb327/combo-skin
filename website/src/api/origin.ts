/** The origins the site uses: our image bucket (screenshots and the copies of the catalog's
 * pictures), from VITE_IMAGE_BASE_URL, and the 3D viewer, from VITE_VIEWER_ORIGIN, both built
 * into the bundle; and, for the dev and preview servers only, the local API that answers
 * `/data/`, from DEV_API_BASE_URL. Used by vite.config.ts and tests. The same rules as the admin
 * dashboard's (admin/src/api/origin.ts). */

/** The local API the dev and preview servers read `/data/` from. Never in the bundle. */
export const DEFAULT_DEV_API_ORIGIN = 'http://localhost:8000'
/** The inbox Worker on this machine, where the dev and preview servers send `/api/`. Never in the
 * bundle. */
export const DEFAULT_DEV_INBOX_ORIGIN = 'http://localhost:8787'
/** The public bucket of the Compose stack's local storage service (path-style). */
export const DEFAULT_IMAGE_BASE_URL = 'http://localhost:9000/local-images'
/** The viewer's local production build (`vite preview` in the viewer project). */
export const DEFAULT_VIEWER_ORIGIN = 'http://127.0.0.1:5321'

/** Returns the value if it is exactly an origin: http(s), a host, an optional port, and nothing
 * else. Plain http is allowed only for the hosts in `httpHosts` (localhost by default). Errors
 * name the variable. */
export function checkOrigin(
  name: string,
  example: string,
  value: string,
  httpHosts: readonly string[] = ['localhost'],
): string {
  const refuse = (why: string) => new Error(`${name} must be an origin such as ${example}: ${why}`)
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw refuse('not a URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw refuse('use http or https')
  if (url.username || url.password) throw refuse('no user info')
  if (url.origin !== value) throw refuse('no path, trailing slash, query or fragment')
  if (url.protocol === 'http:' && !httpHosts.includes(url.hostname)) {
    throw refuse(`plain http only for ${httpHosts.join(' and ')}`)
  }
  return value
}

export function checkDevApiOrigin(value: string): string {
  return checkOrigin('DEV_API_BASE_URL', 'http://localhost:8000', value)
}

/** The public bucket's base URL, as the API's IMAGE_BASE_URL: http(s), a host, an optional port
 * and path, no user info, query or fragment; plain http only for localhost. Returned without a
 * trailing slash. */
export function checkImageBaseUrl(value: string): string {
  const refuse = (why: string) =>
    new Error(`VITE_IMAGE_BASE_URL must be a base URL such as https://images.example.com: ${why}`)
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw refuse('not a URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw refuse('use http or https')
  if (url.username || url.password) throw refuse('no user info')
  if (url.search || url.hash || value.includes('?') || value.includes('#')) {
    throw refuse('no query or fragment')
  }
  if (url.protocol === 'http:' && url.hostname !== 'localhost') throw refuse('plain http only for localhost')
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '')
}

/** The site's own origin, the only one usage is counted on, or undefined when unset or empty. */
export function siteOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined
  return checkOrigin('VITE_SITE_ORIGIN', 'https://example.com', value, ['localhost', '127.0.0.1'])
}

/** The viewer also runs locally on 127.0.0.1, its own preview address. */
export function checkViewerOrigin(value: string): string {
  return checkOrigin('VITE_VIEWER_ORIGIN', 'https://viewer.example.com', value, ['localhost', '127.0.0.1'])
}

/** The configured origin, or the local API when the variable is unset or empty. */
export function devApiOrigin(value: string | undefined): string {
  return value ? checkDevApiOrigin(value) : DEFAULT_DEV_API_ORIGIN
}

/** The configured inbox, or the local Worker when the variable is unset or empty. */
export function devInboxOrigin(value: string | undefined): string {
  return value ? checkOrigin('DEV_INBOX_URL', 'http://localhost:8787', value) : DEFAULT_DEV_INBOX_ORIGIN
}

/** The configured image base URL, or the local bucket when unset or empty. */
export function imageBaseUrl(value: string | undefined): string {
  return value ? checkImageBaseUrl(value) : DEFAULT_IMAGE_BASE_URL
}

/** The configured viewer origin, or the local viewer when unset or empty. */
export function viewerOrigin(value: string | undefined): string {
  return value ? checkViewerOrigin(value) : DEFAULT_VIEWER_ORIGIN
}
