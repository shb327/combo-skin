/** Spec 038, criteria 16 and 17: the daily run, and listing and removing with the token. */
import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { TOKEN, report, startInbox } from './support.mjs'

let inbox
before(async () => {
  inbox = await startInbox()
})
beforeEach(() => inbox.clear())
after(() => inbox.close())

const add = (count, age = 0) =>
  inbox.sql(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO submissions (id, kind, body, received_at)
     SELECT printf('%08x-0000-4000-8000-000000000000', i), 'bug', '{"description":"x"}', unixepoch() - ? FROM n`,
    count,
    age,
  )

test('lists what waits, oldest first, 50 at a time', async () => {
  const sent = report()
  await inbox.post(sent)
  const one = await inbox.list()
  assert.equal(one.status, 200)
  assert.equal(one.headers.get('cache-control'), 'no-store')
  assert.equal(one.json.waiting, 1)
  const [item] = one.json.items
  assert.deepEqual(Object.keys(item), ['seq', 'id', 'kind', 'received_at', 'body'])
  assert.equal(item.id, sent.id)
  assert.equal(item.body.description, sent.description)
  assert.match(item.received_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)

  await add(60)
  const first = (await inbox.list()).json
  assert.equal(first.items.length, 50)
  assert.equal(first.waiting, 61)
  const rest = (await inbox.list(first.items.at(-1).seq)).json
  assert.equal(rest.items.length, 11)
  assert.equal(rest.waiting, 61)
})

test('removes by id, and ids that are not there are fine', async () => {
  const [one, two] = [report(), report()]
  await inbox.post(one)
  await inbox.post(two)
  const gone = await inbox.remove([one.id, crypto.randomUUID()])
  assert.equal(gone.status, 200)
  assert.deepEqual(gone.json, { removed: 1 })
  assert.deepEqual((await inbox.rows('submissions')).map((row) => row.id), [two.id])
  assert.deepEqual((await inbox.remove([one.id])).json, { removed: 0 })
  assert.deepEqual((await inbox.remove([])).json, { removed: 0 })
})

test('refuses a removal or a place of the wrong shape', async () => {
  await add(1)
  for (const ids of ['x', [5], ["' OR 1=1 --"], Array(51).fill(crypto.randomUUID())]) {
    assert.equal((await inbox.remove(ids)).status, 422)
  }
  for (const place of ['x', '-1', '1.5', '']) {
    assert.equal((await inbox.list(place)).status, 422, place)
  }
  assert.equal((await inbox.rows('submissions')).length, 1)
})

test('needs the token, and never a browser', async () => {
  await add(1)
  for (const headers of [
    {},
    { Authorization: TOKEN },
    { Authorization: 'Bearer ' },
    { Authorization: `Bearer ${TOKEN}x` },
    { Authorization: `Bearer ${TOKEN.slice(1)}` },
    { Authorization: `Basic ${TOKEN}` },
  ]) {
    for (const answer of [await inbox.list(0, headers), await inbox.remove([], headers)]) {
      assert.equal(answer.status, 401)
      assert.deepEqual(answer.json, { error: 'not_authenticated' })
    }
  }
  for (const origin of ['https://example.com', 'https://example.org']) {
    const headers = { Authorization: `Bearer ${TOKEN}`, Origin: origin }
    assert.equal((await inbox.list(0, headers)).status, 403)
    assert.equal((await inbox.remove([], headers)).status, 403)
  }
  assert.equal((await inbox.rows('submissions')).length, 1)
})

test('deletes what is too old, once a day', async () => {
  const DAY = 86_400
  await add(1, 91 * DAY)
  await inbox.post(report())
  await inbox.sql('UPDATE submissions SET received_at = received_at - ? WHERE seq = (SELECT max(seq) FROM submissions)', 89 * DAY)
  await inbox.sql('UPDATE attempts SET at = at - ?', 25 * 3600)
  await inbox.sql("INSERT INTO attempts (visitor, at) VALUES ('new', unixepoch() - 23 * 3600)")
  await inbox.daily()
  assert.equal((await inbox.rows('submissions')).length, 1)
  assert.deepEqual((await inbox.rows('attempts')).map((row) => row.visitor), ['new'])
})

test('refuses everything without a token of its own', async () => {
  for (const token of ['', 'short']) {
    const bare = await startInbox({ token })
    try {
      for (const answer of [
        await bare.post(report()),
        await bare.list(0, { Authorization: `Bearer ${token}` }),
        await bare.remove([], { Authorization: `Bearer ${token}` }),
      ]) {
        assert.equal(answer.status, 503)
        assert.deepEqual(answer.json, { error: 'unavailable' })
      }
    } finally {
      await bare.close()
    }
  }
})

test('answers 503 when its database fails', async () => {
  const broken = await startInbox({ migrate: false })
  try {
    for (const answer of [await broken.post(report()), await broken.list(), await broken.remove([crypto.randomUUID()])]) {
      assert.equal(answer.status, 503)
      assert.deepEqual(answer.json, { error: 'unavailable' })
    }
  } finally {
    await broken.close()
  }
})
