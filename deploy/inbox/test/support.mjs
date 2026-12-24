/** The Worker in wrangler's local test server, with a fresh local D1. No account, no network. */
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createTestHarness } from 'wrangler'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const CONFIG = JSON.parse(readFileSync(`${ROOT}wrangler.json`, 'utf8'))
export const SITE = 'https://example.com'
// Not the site's address: the test server rewrites an Origin that is the same as the address called.
const WORKER = 'http://localhost'
export const TOKEN = 'test-token-'.padEnd(48, 'x')

const MIGRATIONS = readdirSync(`${ROOT}migrations`).sort()

/** `migrate: false` leaves the database without tables, and a number takes the first ones only. */
export async function startInbox({ token = TOKEN, migrate = true } = {}) {
  const server = createTestHarness({
    root: ROOT,
    workers: [
      {
        configPath: 'wrangler.json',
        vars: { SITE_ORIGIN: SITE },
        // An empty one is the Worker before its token is set.
        secrets: { COLLECT_TOKEN: token },
      },
    ],
  })
  await server.listen()
  const worker = server.getWorker()
  const { DB } = await worker.getEnv()
  const apply = async (files) => {
    for (const file of files) {
      const sql = readFileSync(`${ROOT}migrations/${file}`, 'utf8').replace(/--.*$/gm, '')
      for (const statement of sql.split(';')) if (statement.trim()) await DB.prepare(statement).run()
    }
  }
  const first = migrate === true ? MIGRATIONS.length : Number(migrate)
  await apply(MIGRATIONS.slice(0, first))

  const call = async (path, init = {}) => {
    const answer = await server.fetch(`${WORKER}${path}`, { redirect: 'manual', ...init })
    const text = await answer.text()
    return { status: answer.status, headers: answer.headers, text, json: text ? JSON.parse(text) : null }
  }
  return {
    db: DB,
    call,
    /** The migrations `migrate` left out. */
    migrateOn: () => apply(MIGRATIONS.slice(first)),
    /** Sends a report the way the site does. */
    post: (body, { ip = '203.0.113.9', headers = {}, path = '/api/submissions/bug' } = {}) =>
      call(path, {
        method: 'POST',
        headers: {
          Origin: SITE,
          'Content-Type': 'application/json',
          'User-Agent': 'TestBrowser/1.0 (Test OS)',
          'cf-connecting-ip': ip,
          ...headers,
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    list: (after = 0, headers = { Authorization: `Bearer ${TOKEN}` }) =>
      call(`/api/submissions?after=${after}`, { headers }),
    remove: (ids, headers = { Authorization: `Bearer ${TOKEN}` }) =>
      call('/api/submissions/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ ids }),
      }),
    rows: async (table) => (await DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()).results,
    sql: (text, ...values) =>
      DB.prepare(text)
        .bind(...values)
        .run(),
    daily: () => worker.scheduled({ cron: CONFIG.triggers.crons[0] }),
    clear: async () => {
      await DB.prepare('DELETE FROM submissions').run()
      await DB.prepare('DELETE FROM attempts').run()
    },
    logs: () => JSON.stringify(server.getLogs()),
    close: () => server.close(),
  }
}

export const report = (changes = {}) => ({
  id: crypto.randomUUID(),
  description: 'The 3D view stays black.',
  contact: 'someone on Discord',
  screen: { width: 1440, height: 900, scale: 2 },
  window: { width: 1440, height: 789 },
  topic: '',
  ...changes,
})

export const combo = (changes = {}) => ({
  id: crypto.randomUUID(),
  gloves: { type: 'sport', finish: 'vice' },
  knife: { type: 'butterfly', finish: 'doppler-phase-2' },
  description: 'The same pink.',
  contact: 'someone on Discord',
  topic: '',
  ...changes,
})
