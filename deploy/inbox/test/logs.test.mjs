/** Spec 038, criterion 28, and spec 039, criterion 30: nothing of a report or a combo, an address or the token reaches a log or an
 * error answer, also when something fails. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CONFIG, TOKEN, combo, report, startInbox } from './support.mjs'

const MARKS = ['mark-slug', 'MARK-TEXT', 'MARK-CONTACT', 'MARK-BROWSER', 'MARK-TOPIC', '198.51.100.23', TOKEN]

for (const [what, options] of [
  ['working', {}],
  ['with a failing database', { migrate: false }],
  ['without its token', { token: '' }],
]) {
  test(`logs nothing, ${what}`, async () => {
    const inbox = await startInbox(options)
    try {
      const sent = { ip: '198.51.100.23', headers: { 'User-Agent': 'MARK-BROWSER' } }
      const marked = (changes) => report({ description: 'MARK-TEXT', contact: 'MARK-CONTACT', ...changes })
      const toCombo = { ...sent, path: '/api/submissions/combo' }
      const pair = { gloves: { type: 'mark-slug', finish: 'a' }, knife: { type: 'b', finish: 'mark-slug' } }
      const idea = (changes) => combo({ ...pair, description: 'MARK-TEXT', contact: 'MARK-CONTACT', ...changes })
      const answers = [
        await inbox.post(marked(), sent),
        await inbox.post(marked({ topic: 'MARK-TOPIC' }), sent),
        await inbox.post(marked({ contact: 'MARK-CONTACT'.repeat(50) }), sent),
        await inbox.post('{"description": "MARK-TEXT', sent),
        await inbox.post(idea(), toCombo),
        await inbox.post(idea({ topic: 'MARK-TOPIC' }), toCombo),
        await inbox.post(idea({ knife: { type: 'mark-slug', finish: 'MARK-TEXT' } }), toCombo),
        await inbox.remove(['MARK-TEXT']),
        await inbox.list('MARK-TEXT'),
      ]
      for (const answer of answers) for (const mark of MARKS) assert.ok(!answer.text.includes(mark), answer.text)
      for (const mark of MARKS) assert.ok(!inbox.logs().includes(mark), mark)
    } finally {
      await inbox.close()
    }
  })
}

test('is set up without logs and without an address of its own', () => {
  assert.deepEqual(CONFIG.observability, { enabled: false })
  assert.equal(CONFIG.workers_dev, false)
  assert.equal(CONFIG.preview_urls, false)
})
