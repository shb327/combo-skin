/** Usage counts (spec 041): what the site may add, the day's limits, and collecting. */
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { TOKEN, combo, report, startInbox } from './support.mjs'

const DAY = 86_400_000
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10)
const today = () => dayOf(Date.now())
const ago = (days) => dayOf(Date.now() - days * DAY)
const COMBO = '0a1b2c3d4e5f'
const EVERY = [
  ['item_view', 'glove/sport/vice'],
  ['item_view', 'knife/karambit/vanilla'],
  ['combo_view', COMBO],
  ['view_3d', COMBO],
  ['map_pick', 'de_dust2'],
  ['agent_pick', '5404'],
  ['playground_open'],
  ['playground_pick', 'knife/karambit/fade'],
  ['search'],
]

let inbox
before(async () => {
  inbox = await startInbox()
})
after(() => inbox.close())
beforeEach(async () => {
  await inbox.clear()
  await inbox.sql('DELETE FROM counts')
  await inbox.sql('DELETE FROM count_days')
})

const send = (body, headers = {}) =>
  fetchCounts(typeof body === 'string' ? body : JSON.stringify(Array.isArray(body) ? { events: body } : body), headers)
const fetchCounts = (body, headers) => inbox.post(body, { path: '/api/counts', headers })
const auth = { Authorization: `Bearer ${TOKEN}` }
const get = (path, headers = auth) => inbox.call(path, { headers })
const remove = (day, headers = auth) =>
  inbox.call('/api/counts/remove', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ day }),
  })
const counts = async () => (await inbox.sql('SELECT * FROM counts ORDER BY day, event, target')).results
const dayRow = async (day = today()) =>
  (await inbox.sql('SELECT * FROM count_days WHERE day = ?1', day)).results[0]
/** A day with this many totals, as counting would have left it. */
async function past(day, totals = 1, { n = 3, full = 0 } = {}) {
  await inbox.sql(
    `INSERT INTO counts SELECT ?1, 'combo_view', printf('%012d', value), ?3
     FROM (WITH RECURSIVE c(value) AS (SELECT 1 UNION ALL SELECT value + 1 FROM c WHERE value < ?2) SELECT value FROM c)`,
    day, totals, n,
  )
  await inbox.sql('INSERT INTO count_days VALUES (?1, ?2, ?2, 0, ?3)', day, totals, full)
}

test('every kind of event adds 1 to its total of the day', async () => {
  const answer = await send(EVERY)
  assert.equal(answer.status, 204)
  assert.equal(answer.text, '')
  await send([['combo_view', COMBO]])
  const rows = await counts()
  assert.equal(rows.length, EVERY.length)
  for (const [event, target = ''] of EVERY) {
    const row = rows.find((one) => one.event === event && one.target === target)
    assert.deepEqual(row, { day: today(), event, target, n: event === 'combo_view' ? 2 : 1 })
  }
  assert.deepEqual(await dayRow(), { day: today(), written: 12, totals: 9, removed: 0, is_full: 0 })
})

test('one request adds at most 1 to any total', async () => {
  await send([['search'], ['search'], ['view_3d', COMBO], ['view_3d', COMBO]])
  assert.deepEqual((await counts()).map((row) => row.n), [1, 1])
})

test('requests that arrive together are all counted', async () => {
  const answers = await Promise.all(Array.from({ length: 20 }, () => send([['combo_view', COMBO], ['search']])))
  assert.ok(answers.every((answer) => answer.status === 204))
  assert.deepEqual((await counts()).map((row) => row.n), [20, 20])
})

test('anything else is refused, and stores nothing', async () => {
  const many = Array.from({ length: 51 }, (_, i) => ['combo_view', String(i).padStart(12, '0')])
  const wrong = [
    [], many, {}, { events: null }, { events: [['search']], visitor: 'x' }, { events: 'search' },
    [['nothing']], [['constructor']], [[]], ['search'], [[1]], [['search', 'karambit']], [['search', '']],
    [['item_view']], [['item_view', 'glove/sport']], [['item_view', 'gloves/sport/vice']],
    [['item_view', 'glove/Sport/vice']], [['item_view', `glove/sport/${'a'.repeat(65)}`]],
    [['item_view', 'glove/sport/vice\n']], [['item_view', 'glove/sport/vice', 5]],
    [['combo_view', 'short']], [['combo_view', '0A1B2C3D4E5F']], [['combo_view', 123456789012]],
    [['map_pick', 'De Dust']], [['map_pick', 'a'.repeat(33)]],
    [['agent_pick', '0']], [['agent_pick', '05404']], [['agent_pick', '1000000']], [['agent_pick', 5404]],
    // One wrong event refuses them all.
    [['search'], ['nothing']],
  ]
  for (const body of wrong) {
    const answer = await send(body)
    assert.equal(answer.status, 422, JSON.stringify(body).slice(0, 80))
    assert.equal(answer.json.error, 'invalid')
  }
  const refused = async (status, error, body, headers) => {
    const answer = await send(body, headers)
    assert.deepEqual([answer.status, answer.json.error], [status, error])
  }
  await refused(400, 'invalid_json', '')
  await refused(400, 'invalid_json', '[1]')
  await refused(413, 'too_large', `{"events":[["search"]]}${' '.repeat(8 * 1024)}`)
  await refused(415, 'unsupported_media_type', EVERY, { 'Content-Type': 'text/plain' })
  for (const origin of ['https://other.example', 'null', 'https://example.com.other.example']) {
    await refused(403, 'origin_not_allowed', EVERY, { Origin: origin })
  }
  assert.deepEqual(await counts(), [])
  assert.equal(await dayRow(), undefined)
})

test('programs that say so are not counted, and a phone called Cubot is', async () => {
  for (const name of [
    'Mozilla/5.0 (compatible; Googlebot/2.1)', 'bingbot/2.0', 'SomeCrawler/1.0', 'Baiduspider',
    'Mozilla/5.0 HeadlessChrome/140.0.0.0 Safari/537.36',
  ]) {
    const answer = await send([['search']], { 'User-Agent': name })
    assert.deepEqual([answer.status, answer.json.error], [403, 'automated'], name)
  }
  assert.deepEqual(await counts(), [])
  assert.equal((await send([['search']], { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14; CUBOT KINGKONG)' })).status, 204)
})

test('a day is full at 70,000 rows written, and the forms go on', async () => {
  await inbox.sql('INSERT INTO count_days VALUES (?1, 69996, 1, 0, 0)', today())
  assert.equal((await send([['search'], ['playground_open'], ['combo_view', COMBO]])).status, 204)
  assert.equal((await dayRow()).written, 70_000)
  const answer = await send([['search']])
  assert.deepEqual([answer.status, answer.json.error], [429, 'daily_limit'])
  assert.equal((await dayRow()).is_full, 1)
  assert.equal((await counts()).find((row) => row.event === 'search').n, 1)
  assert.equal((await inbox.post(report())).status, 201)
  assert.equal((await inbox.post(combo(), { path: '/api/submissions/combo' })).status, 201)
})

test('a day is full at 10,000 totals, for known ones too', async () => {
  await past(today(), 9_999)
  assert.equal((await send([['search']])).status, 204)
  assert.equal((await send([['search']])).status, 204)
  assert.equal((await send([['playground_open']])).status, 429)
  // The day is marked: nothing more is added, so its totals all miss the same part of it.
  assert.equal((await send([['search']])).status, 429)
  assert.equal((await counts()).length, 10_000)
})

test('collecting needs the token and never comes from a page', async () => {
  await past(ago(3))
  const calls = [
    (headers) => get('/api/counts', headers),
    (headers) => get(`/api/counts/${ago(3)}`, headers),
    (headers) => remove(ago(3), headers),
  ]
  for (const call of calls) {
    for (const headers of [{}, { Authorization: 'Bearer wrong' }, { Authorization: `Basic ${TOKEN}` }]) {
      assert.deepEqual([(await call(headers)).status, (await call(headers)).json.error], [401, 'not_authenticated'])
    }
    assert.equal((await call({ ...auth, Origin: 'https://example.com' })).status, 403)
  }
  assert.equal((await counts()).length, 1)
})

test('the days are listed, and a day\'s totals come 1,000 at a time in order', async () => {
  await past(ago(3), 2_500, { full: 1 })
  await send([['search']])
  assert.deepEqual((await get('/api/counts')).json, {
    days: [
      { day: ago(3), over: true, full: true },
      { day: today(), over: false, full: false },
    ],
  })
  const found = []
  let after = ''
  let pages = 0
  for (let more = true; more; pages++) {
    const { json } = await get(`/api/counts/${ago(3)}${after}`)
    found.push(...json.counts)
    more = json.more
    after = `?after=${found.at(-1)[0]},${found.at(-1)[1]}`
  }
  assert.equal(pages, 3)
  assert.equal(new Set(found.map(([, target]) => target)).size, 2_500)
  assert.deepEqual(found[0], ['combo_view', '000000000001', 3])
  assert.deepEqual((await get(`/api/counts/${today()}`)).json, { counts: [['search', '', 1]], more: false })
  assert.deepEqual((await get(`/api/counts/${ago(9)}`)).json, { counts: [], more: false })
  for (const path of ['/api/counts/2026-13-01', '/api/counts/2026-02-30', '/api/counts/x', `/api/counts/${today()}?after=x`]) {
    assert.ok([404, 422].includes((await get(path)).status), path)
  }
})

test('only a day that is over is removed', async () => {
  await past(ago(2), 5)
  await send([['search']])
  const early = await remove(today())
  assert.deepEqual([early.status, early.json.error], [409, 'not_over'])
  assert.equal((await remove(dayOf(Date.now() + 2 * DAY))).status, 409)
  // Yesterday is over from 01:00 UTC.
  await past(ago(1), 1)
  const hour = new Date().getUTCHours()
  assert.equal((await remove(ago(1))).status, hour < 1 ? 409 : 200)
  assert.deepEqual((await remove(ago(2))).json, { removed: 5 })
  assert.deepEqual((await remove(ago(2))).json, { removed: 0 })
  assert.equal(await dayRow(ago(2)), undefined)
  assert.equal((await counts()).filter((row) => row.day === today()).length, 1)
  for (const day of ['', 'x', '2026-02-30', 7, null]) assert.equal((await remove(day)).status, 422)
})

test('at most 20,000 rows are removed a day', async () => {
  await past(ago(4), 9_000)
  await past(ago(3), 9_000)
  await past(ago(2), 9_000)
  assert.equal((await remove(ago(4))).status, 200)
  assert.equal((await remove(ago(3))).status, 200)
  const answer = await remove(ago(2))
  assert.deepEqual([answer.status, answer.json.error], [429, 'daily_limit'])
  assert.equal((await counts()).length, 9_000)
  // Removing alone makes no day to collect, and leaves counting its own allowance.
  assert.deepEqual((await get('/api/counts')).json.days.map((one) => one.day), [ago(2)])
  assert.equal((await send([['search']])).status, 204)
})

test('the daily run deletes days nobody collected in 90 days', async () => {
  await past(ago(92), 2)
  await past(ago(91), 2)
  await past(ago(89), 2)
  await inbox.daily()
  assert.deepEqual([...new Set((await counts()).map((row) => row.day))], [ago(89)])
})

test('only totals are stored, and nothing is logged', async () => {
  await send(EVERY, { 'User-Agent': 'MARK-BROWSER/1.0', Referer: 'https://example.com/MARK', 'cf-connecting-ip': '203.0.113.77' })
  await send([['item_view', 'glove/mark/wrong target']])
  const stored = JSON.stringify([await counts(), await dayRow()])
  assert.ok(!/MARK|203\.0\.113/.test(stored))
  assert.deepEqual(Object.keys((await counts())[0]), ['day', 'event', 'target', 'n'])
  assert.equal((await inbox.rows('attempts')).length, 0)
  const logs = inbox.logs()
  for (const secret of ['mark', '203.0.113', COMBO, TOKEN]) assert.ok(!logs.includes(secret), secret)
})

test('without a token of its own, counting and collecting are unavailable', async () => {
  const bare = await startInbox({ token: '' })
  try {
    const page = { Origin: 'https://example.com', 'Content-Type': 'application/json', 'User-Agent': 'TestBrowser/1.0' }
    for (const answer of [
      await bare.call('/api/counts', { method: 'POST', headers: page, body: JSON.stringify({ events: EVERY }) }),
      await bare.call('/api/counts', { headers: auth }),
      await bare.call(`/api/counts/${ago(3)}`, { headers: auth }),
      await bare.call('/api/counts/remove', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth }, body: JSON.stringify({ day: ago(3) }) }),
    ]) {
      assert.deepEqual([answer.status, answer.json], [503, { error: 'unavailable' }])
    }
    assert.equal((await bare.sql('SELECT COUNT(*) AS n FROM counts')).results[0].n, 0)
  } finally {
    await bare.close()
  }
})

test('without its tables, counting is unavailable and the forms go on', async () => {
  // A Worker deployed before its counts tables were made.
  const older = await startInbox({ migrate: 2 })
  try {
    const page = { Origin: 'https://example.com', 'Content-Type': 'application/json', 'User-Agent': 'TestBrowser/1.0' }
    for (const answer of [
      await older.call('/api/counts', { method: 'POST', headers: page, body: JSON.stringify({ events: EVERY }) }),
      await older.call('/api/counts', { headers: auth }),
      await older.call(`/api/counts/${ago(3)}`, { headers: auth }),
    ]) {
      assert.deepEqual([answer.status, answer.json], [503, { error: 'unavailable' }])
    }
    assert.equal((await older.post(report())).status, 201)
    assert.equal((await older.post(combo(), { path: '/api/submissions/combo' })).status, 201)
  } finally {
    await older.close()
  }
})
