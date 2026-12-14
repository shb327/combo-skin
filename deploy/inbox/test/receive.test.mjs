/** Spec 038, criteria 11 to 15: what the Worker stores, what it refuses, and its limits. */
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { store } from '../src/store.js'
import { visitorCode } from '../src/visitor.js'
import { SITE, TOKEN, report, startInbox } from './support.mjs'

let inbox
before(async () => {
  inbox = await startInbox()
})
beforeEach(() => inbox.clear())
after(() => inbox.close())

const refuses = async (sent, status, error) => {
  assert.equal(sent.status, status, sent.text)
  assert.equal(sent.json.error, error)
  assert.deepEqual(await inbox.rows('submissions'), [])
  assert.deepEqual(await inbox.rows('attempts'), [])
}

test('stores a report with exactly its fields, and no address', async () => {
  const sent = report()
  const answer = await inbox.post(sent)
  assert.equal(answer.status, 201)
  assert.deepEqual(answer.json, { status: 'stored' })
  assert.equal(answer.headers.get('cache-control'), 'no-store')
  assert.equal(answer.headers.get('x-content-type-options'), 'nosniff')
  assert.match(answer.headers.get('content-type'), /^application\/json/)
  assert.equal(answer.headers.get('access-control-allow-origin'), null)

  const [row, ...others] = await inbox.rows('submissions')
  assert.deepEqual(others, [])
  assert.deepEqual(Object.keys(row), ['seq', 'id', 'kind', 'body', 'received_at'])
  assert.equal(row.id, sent.id)
  assert.equal(row.kind, 'bug')
  assert.ok(Math.abs(row.received_at - Date.now() / 1000) < 60)
  assert.deepEqual(JSON.parse(row.body), {
    description: sent.description,
    contact: sent.contact,
    browser: 'TestBrowser/1.0 (Test OS)',
    screen: sent.screen,
    window: sent.window,
  })
  const [attempt] = await inbox.rows('attempts')
  assert.deepEqual(Object.keys(attempt), ['visitor', 'at', 'kind'])
  const stored = JSON.stringify([row, attempt])
  assert.ok(!stored.includes('203.0.113.9'))
  assert.ok(!JSON.stringify(row).includes(attempt.visitor))
})

test('stores a report of a description alone', async () => {
  const answer = await inbox.post({ id: crypto.randomUUID(), description: 'Broken' })
  assert.equal(answer.status, 201)
  const [row] = await inbox.rows('submissions')
  assert.deepEqual(JSON.parse(row.body), {
    description: 'Broken',
    contact: null,
    browser: 'TestBrowser/1.0 (Test OS)',
    screen: null,
    window: null,
  })
})

test('trims text, keeps its line breaks and drops control characters', async () => {
  await inbox.post(report({ description: '  one\r\ntwo\u0000\u001b[31m\tthree\ud800  ', contact: ' me\u0007 ' }))
  const [row] = await inbox.rows('submissions')
  const body = JSON.parse(row.body)
  assert.equal(body.description, 'one\ntwo[31m\tthree�')
  assert.equal(body.contact, 'me')
})

test('takes every field at its limit', async () => {
  const sent = report({
    description: '😀'.repeat(4000),
    contact: 'é'.repeat(200),
    screen: { width: 100_000, height: 0, scale: 10 },
    window: { width: 0, height: 100_000 },
  })
  const answer = await inbox.post(sent, { headers: { 'User-Agent': 'U'.repeat(500) } })
  assert.equal(answer.status, 201, answer.text)
  const [row] = await inbox.rows('submissions')
  assert.equal(JSON.parse(row.body).browser, 'U'.repeat(400))
})

for (const [what, changes, fields] of [
  ['a description over 4,000 characters', { description: 'a'.repeat(4001) }, ['description']],
  ['no description', { description: undefined }, ['description']],
  ['a blank description', { description: ' \n​ ' }, ['description']],
  ['a description that is not text', { description: 5 }, ['description']],
  ['a contact over 200 characters', { contact: 'a'.repeat(201) }, ['contact']],
  ['a contact of two lines', { contact: 'a\nb' }, ['contact']],
  ['a bad id', { id: 'one' }, ['id']],
  ['no id', { id: undefined }, ['id']],
  ['a screen past the limit', { screen: { width: 100_001, height: 1 } }, ['screen']],
  ['a negative window', { window: { width: -1, height: 1 } }, ['window']],
  ['half a pixel', { window: { width: 1.5, height: 1 } }, ['window']],
  ['a scale past the limit', { screen: { width: 1, height: 1, scale: 11 } }, ['screen']],
  ['an unknown field in the screen', { screen: { width: 1, height: 1, depth: 8 } }, ['screen']],
  ['an unknown field', { name: 'Someone' }, ['name']],
  ['two bad fields', { description: '', contact: 7 }, ['description', 'contact']],
]) {
  test(`refuses ${what}`, async () => {
    const answer = await inbox.post(report(changes))
    await refuses(answer, 422, 'invalid')
    assert.deepEqual(answer.json.fields, fields)
  })
}

test('refuses a filled hidden field', async () => {
  await refuses(await inbox.post(report({ topic: 'Buy now' })), 422, 'refused')
})

test('refuses any origin but the site’s', async () => {
  for (const origin of ['https://example.org', 'http://example.com', 'https://www.example.com', 'null', `${SITE}/`]) {
    await refuses(await inbox.post(report(), { headers: { Origin: origin } }), 403, 'origin_not_allowed')
  }
  const none = await inbox.call('/api/submissions/bug', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report()),
  })
  await refuses(none, 403, 'origin_not_allowed')
})

test('refuses another content type, a broken body and one that is no object', async () => {
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']) {
    await refuses(
      await inbox.post(report(), { headers: { 'Content-Type': type } }),
      415,
      'unsupported_media_type',
    )
  }
  for (const body of ['{', '', '[]', 'null', '"text"']) {
    await refuses(await inbox.post(body), 400, 'invalid_json')
  }
  const charset = await inbox.post(report(), { headers: { 'Content-Type': 'application/json; charset=utf-8' } })
  assert.equal(charset.status, 201)
})

test('refuses a body over 32 KiB', async () => {
  const padded = (size) => {
    const body = JSON.stringify(report())
    return body + ' '.repeat(size - body.length)
  }
  await refuses(await inbox.post(padded(32 * 1024 + 1)), 413, 'too_large')
  assert.equal((await inbox.post(padded(32 * 1024))).status, 201)
})

test('answers 404 for anything else under /api/', async () => {
  for (const [path, method] of [
    ['/api/', 'GET'],
    ['/api/submissions/idea', 'POST'],
    ['/api/submissions/combo', 'GET'],
    ['/api/submissions/bug', 'GET'],
    ['/api/submissions/bug', 'OPTIONS'],
    ['/api/submissions/__proto__', 'POST'],
    ['/api/submissions/remove', 'DELETE'],
  ]) {
    const answer = await inbox.call(path, { method, headers: { Origin: SITE } })
    assert.equal(answer.status, 404, `${method} ${path}`)
    assert.equal(answer.headers.get('access-control-allow-origin'), null)
  }
})

test('stores the same id once', async () => {
  const sent = report()
  assert.equal((await inbox.post(sent)).status, 201)
  assert.equal((await inbox.post({ ...sent, description: 'Another text' })).status, 201)
  const rows = await inbox.rows('submissions')
  assert.equal(rows.length, 1)
  assert.equal(JSON.parse(rows[0].body).description, sent.description)
  assert.equal((await inbox.rows('attempts')).length, 1)
})

test('stores 5 an hour from one visitor, also at once', async () => {
  const answers = await Promise.all(Array.from({ length: 10 }, () => inbox.post(report())))
  assert.equal(answers.filter((a) => a.status === 201).length, 5)
  const refused = answers.filter((a) => a.status !== 201)
  assert.deepEqual([...new Set(refused.map((a) => `${a.status} ${a.json.error}`))], ['429 visitor_limit'])
  assert.equal((await inbox.rows('submissions')).length, 5)
  assert.equal((await inbox.rows('attempts')).length, 5)

  // Another visitor isn't held up, and a retry of a stored report still says so.
  assert.equal((await inbox.post(report(), { ip: '203.0.113.10' })).status, 201)
  const [first] = await inbox.rows('submissions')
  assert.equal((await inbox.post(report({ id: first.id }))).status, 201)

  await inbox.sql('UPDATE attempts SET at = at - 3601')
  assert.equal((await inbox.post(report())).status, 201)
})

const many = (table, columns, values, count) =>
  inbox.sql(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO ${table} (${columns}) SELECT ${values} FROM n`,
    count,
  )

test('stores 100 in 24 hours from everyone', async () => {
  await many('attempts', 'visitor, at', "'v' || i, unixepoch() - 80000", 99)
  assert.equal((await inbox.post(report())).status, 201)
  const refused = await inbox.post(report(), { ip: '203.0.113.77' })
  assert.equal(refused.status, 429)
  assert.equal(refused.json.error, 'daily_limit')
  assert.equal((await inbox.rows('submissions')).length, 1)
  await inbox.sql('UPDATE attempts SET at = at - 6500')
  assert.equal((await inbox.post(report(), { ip: '203.0.113.77' })).status, 201)
})

test('holds 1,000 waiting', async () => {
  await many('submissions', 'id, kind, body, received_at', "'id' || i, 'bug', '{}', unixepoch()", 999)
  assert.equal((await inbox.post(report())).status, 201)
  const refused = await inbox.post(report())
  assert.equal(refused.status, 503)
  assert.equal(refused.json.error, 'inbox_full')
  assert.equal((await inbox.rows('submissions')).length, 1000)
})

test('counts one IPv6 network as one visitor', async () => {
  const day = new Date('2026-12-14T10:00:00Z')
  const code = (ip, at = day, token = TOKEN) => visitorCode(token, ip, at)
  assert.equal(await code('2001:db8:1:2::1'), await code('2001:0DB8:0001:0002:ffff::9'))
  assert.notEqual(await code('2001:db8:1:2::1'), await code('2001:db8:1:3::1'))
  assert.equal(await code('::ffff:203.0.113.9'), await code('203.0.113.9'))
  assert.notEqual(await code('203.0.113.9'), await code('203.0.113.10'))
  // Another day or another token gives another code, so codes can't be followed or tried out.
  assert.notEqual(await code('203.0.113.9'), await code('203.0.113.9', new Date('2026-12-15T10:00:00Z')))
  assert.notEqual(await code('203.0.113.9'), await code('203.0.113.9', day, 'another-token'))
  assert.match(await code('203.0.113.9'), /^[0-9a-f]{64}$/)
})

test('reads only a few rows for a visitor over the limit, however many wait', async () => {
  await many('submissions', 'id, kind, body, received_at', "'id' || i, 'bug', '{}', unixepoch()", 900)
  for (let i = 0; i < 5; i++) assert.equal((await inbox.post(report())).status, 201)
  let read = 0
  const db = {
    prepare: (sql) => {
      const statement = inbox.db.prepare(sql)
      return {
        bind: (...values) => ({
          first: async () => {
            const all = await statement.bind(...values).all()
            read += all.meta.rows_read
            return all.results[0]
          },
        }),
      }
    },
    batch: () => assert.fail('asked for the insert'),
  }
  const [{ visitor }] = await inbox.rows('attempts')
  const limit = await store(db, { id: crypto.randomUUID(), kind: 'bug', visitor, now: Math.floor(Date.now() / 1000) })
  assert.equal(limit, 'visitor_limit')
  assert.ok(read > 0 && read < 20, `${read} rows`)
})
