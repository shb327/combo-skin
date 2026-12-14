/** Spec 039, criteria 10 to 14: combos at the Worker, limits of their own, and the tables of spec
 * 038 carried on. */
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { SITE, combo, report, startInbox } from './support.mjs'

const PATH = '/api/submissions/combo'

let inbox
before(async () => {
  inbox = await startInbox()
})
beforeEach(() => inbox.clear())
after(() => inbox.close())

const send = (body, options = {}) => inbox.post(body, { path: PATH, ...options })

const refuses = async (sent, status, error) => {
  assert.equal(sent.status, status, sent.text)
  assert.equal(sent.json.error, error)
  assert.deepEqual(await inbox.rows('submissions'), [])
  assert.deepEqual(await inbox.rows('attempts'), [])
}

test('stores a combo with exactly its fields, and nothing of the browser or the address', async () => {
  const sent = combo()
  const answer = await send(sent)
  assert.equal(answer.status, 201)
  assert.deepEqual(answer.json, { status: 'stored' })
  const [row, ...others] = await inbox.rows('submissions')
  assert.deepEqual(others, [])
  assert.deepEqual([row.id, row.kind], [sent.id, 'combo'])
  assert.deepEqual(JSON.parse(row.body), {
    gloves: sent.gloves,
    knife: sent.knife,
    description: sent.description,
    contact: sent.contact,
  })
  const [attempt] = await inbox.rows('attempts')
  assert.equal(attempt.kind, 'combo')
  const stored = JSON.stringify([row, attempt])
  for (const unwanted of ['TestBrowser', '203.0.113.9']) assert.ok(!stored.includes(unwanted))
  assert.ok(!JSON.stringify(row).includes(attempt.visitor))
})

test('stores a pair alone, and nothing to read as no text', async () => {
  const { id, gloves, knife } = combo()
  assert.equal((await send({ id, gloves, knife })).status, 201)
  assert.equal((await send(combo({ description: ' \n\u200b ', contact: '  ' }))).status, 201)
  for (const row of await inbox.rows('submissions')) {
    const { description, contact } = JSON.parse(row.body)
    assert.deepEqual([description, contact], [null, null])
  }
})

test('cleans the description as a report\u2019s', async () => {
  await send(combo({ description: '  one\r\ntwo\u0000 ' }))
  const [row] = await inbox.rows('submissions')
  assert.equal(JSON.parse(row.body).description, 'one\ntwo')
})

test('takes every field at its limit', async () => {
  const longest = { type: 'a'.repeat(64), finish: `3${'-'.repeat(63)}` }
  const answer = await send(
    combo({ gloves: longest, knife: longest, description: '😀'.repeat(4000), contact: 'é'.repeat(200) }),
  )
  assert.equal(answer.status, 201, answer.text)
})

const VICE = { type: 'sport', finish: 'vice' }
for (const [what, changes, fields] of [
  ['no gloves', { gloves: undefined }, ['gloves']],
  ['no knife', { knife: undefined }, ['knife']],
  ['neither', { gloves: null, knife: null }, ['gloves', 'knife']],
  ['a list for a knife', { knife: ['karambit', 'fade'] }, ['knife']],
  ['text for gloves', { gloves: 'sport/vice' }, ['gloves']],
  ['half a pair', { gloves: { type: 'sport' } }, ['gloves']],
  ['an empty finish', { gloves: { ...VICE, finish: '' } }, ['gloves']],
  ['a slug over 64 characters', { gloves: { ...VICE, finish: 'a'.repeat(65) } }, ['gloves']],
  ['a slug in capitals', { gloves: { ...VICE, type: 'Sport' } }, ['gloves']],
  ['a slug that starts with a hyphen', { gloves: { ...VICE, type: '-sport' } }, ['gloves']],
  ['a slug with markup', { knife: { ...VICE, type: '<b>' } }, ['knife']],
  ['a slug with a line break', { knife: { ...VICE, finish: 'vice\n' } }, ['knife']],
  ['a slug that is a number', { knife: { ...VICE, finish: 5 } }, ['knife']],
  ['more in a finish', { gloves: { ...VICE, float: 0.1 } }, ['gloves']],
  ['a description over 4,000 characters', { description: 'a'.repeat(4001) }, ['description']],
  ['a description that is not text', { description: 5 }, ['description']],
  ['a contact over 200 characters', { contact: 'a'.repeat(201) }, ['contact']],
  ['a bad id', { id: 'one' }, ['id']],
  ['a screen', { screen: { width: 1, height: 1 } }, ['screen']],
  ['a window', { window: { width: 1, height: 1 } }, ['window']],
  ['an unknown field', { rating: 10 }, ['rating']],
]) {
  test(`refuses ${what}`, async () => {
    const answer = await send(combo(changes))
    await refuses(answer, 422, 'invalid')
    assert.deepEqual(answer.json.fields, fields)
  })
}

test('refuses a filled hidden field and any origin but the site\u2019s', async () => {
  await refuses(await send(combo({ topic: 'Buy now' })), 422, 'refused')
  await refuses(await send(combo(), { headers: { Origin: 'https://example.org' } }), 403, 'origin_not_allowed')
  const none = await inbox.call(PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(combo()),
  })
  await refuses(none, 403, 'origin_not_allowed')
})

test('says that an empty request is no JSON, which a deploy asks for, and stores nothing', async () => {
  for (const kind of ['bug', 'combo']) {
    await refuses(await inbox.post('', { path: `/api/submissions/${kind}` }), 400, 'invalid_json')
  }
  assert.equal((await inbox.post('', { path: '/api/submissions/idea' })).json.error, 'not_found')
})

test('stores the same id once', async () => {
  const sent = combo()
  for (let i = 0; i < 2; i++) assert.equal((await send(sent)).status, 201)
  assert.equal((await inbox.rows('submissions')).length, 1)
  assert.equal((await inbox.rows('attempts')).length, 1)
})

const statuses = (answers) => answers.map((a) => (a.status === 201 ? 'stored' : a.json.error)).sort()

test('stores 10 an hour from one visitor, also at once, beside 5 reports', async () => {
  const answers = await Promise.all(Array.from({ length: 12 }, () => send(combo())))
  assert.deepEqual(statuses(answers), [...Array(10).fill('stored'), 'visitor_limit', 'visitor_limit'])
  const reports = []
  for (let i = 0; i < 6; i++) reports.push(await inbox.post(report()))
  assert.deepEqual(statuses(reports), [...Array(5).fill('stored'), 'visitor_limit'])
})

test('stores 10 combos from one who sent 5 reports', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await inbox.post(report())).status, 201)
  for (let i = 0; i < 10; i++) assert.equal((await send(combo())).status, 201)
  assert.equal((await send(combo())).json.error, 'visitor_limit')
})

const many = (table, columns, values, count) =>
  inbox.sql(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO ${table} (${columns}) SELECT ${values} FROM n`,
    count,
  )

for (const [kind, other] of [
  ['combo', 'bug'],
  ['bug', 'combo'],
]) {
  const body = { bug: report, combo }
  const post = (name) => inbox.post(body[name](), { path: `/api/submissions/${name}` })

  test(`stores 100 of ${kind} in 24 hours, and ${other} after that`, async () => {
    await many('attempts', 'visitor, at, kind', `'v' || i, unixepoch() - 80000, '${kind}'`, 99)
    assert.equal((await post(kind)).status, 201)
    const refused = await post(kind)
    assert.deepEqual([refused.status, refused.json.error], [429, 'daily_limit'])
    assert.equal((await post(other)).status, 201)
  })

  test(`holds 1,000 of ${kind} waiting, and ${other} after that`, async () => {
    await many('submissions', 'id, kind, body, received_at', `'id' || i, '${kind}', '{}', unixepoch()`, 999)
    assert.equal((await post(kind)).status, 201)
    const refused = await post(kind)
    assert.deepEqual([refused.status, refused.json.error], [503, 'inbox_full'])
    assert.equal((await post(other)).status, 201)
  })
}

test('lists both kinds together, in order', async () => {
  const [bug, idea] = [report(), combo()]
  await inbox.post(bug)
  await send(idea)
  const { items, waiting } = (await inbox.list()).json
  assert.equal(waiting, 2)
  assert.deepEqual(items.map((item) => [item.id, item.kind]), [[bug.id, 'bug'], [idea.id, 'combo']])
  assert.deepEqual(items[1].body.gloves, idea.gloves)
})

test('carries on the tables of spec 038', async () => {
  const old = await startInbox({ migrate: 1 })
  try {
    const id = crypto.randomUUID()
    const insert = "INSERT INTO submissions (id, kind, body, received_at) VALUES (?, 'bug', ?, unixepoch())"
    await old.sql(insert, id, '{"description":"Waits"}')
    const before = (await old.list()).json
    assert.equal(before.waiting, 1)
    await old.migrateOn()
    assert.deepEqual((await old.list()).json, before)

    // The visitor's four from before count, and one more as the old Worker still writes it.
    await old.post(report())
    const [{ visitor }] = await old.rows('attempts')
    for (let i = 0; i < 4; i++) await old.sql('INSERT INTO attempts (visitor, at) VALUES (?, unixepoch())', visitor)
    assert.deepEqual([...new Set((await old.rows('attempts')).map((row) => row.kind))], ['bug'])
    assert.equal((await old.post(report())).json.error, 'visitor_limit')
    assert.equal((await old.post(combo(), { path: PATH })).status, 201)
  } finally {
    await old.close()
  }
})

test('keeps attempts counted before the change', async () => {
  const old = await startInbox({ migrate: 1 })
  try {
    for (let i = 0; i < 100; i++) await old.sql("INSERT INTO attempts (visitor, at) VALUES ('v', unixepoch())")
    await old.migrateOn()
    assert.equal((await old.rows('attempts')).length, 100)
    assert.equal((await old.post(report())).json.error, 'daily_limit')
    assert.equal((await old.post(combo(), { path: PATH })).status, 201)
  } finally {
    await old.close()
  }
})

test('answers the page with no CORS headers', async () => {
  const answer = await send(combo(), { headers: { Origin: SITE } })
  assert.equal(answer.headers.get('access-control-allow-origin'), null)
})
