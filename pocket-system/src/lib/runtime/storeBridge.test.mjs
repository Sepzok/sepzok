import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installStoreBridge } from './storeBridge.ts'

function setup(html, schema) {
  let onMessage
  const requests = []
  const win = { addEventListener(type, callback) { if (type === 'message') onMessage = callback } }
  const parent = { postMessage(message) { requests.push(message) } }
  const body = installStoreBridge(html, schema).replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '')
  new Function('window', 'parent', body)(win, parent)
  function reply(result, error) {
    const data = { ...requests.at(-1), type: 'response', result, error, code: error }
    onMessage({ source: parent, data })
  }
  return { store: win.sepzok.store, requests, reply }
}

test('an expense renders immediately and still appears on reopen without another write', async () => {
  const { store, requests, reply } = setup()
  const record = { id: 'expense', amount: 13.25, purpose: '车票', revision: 'user', then: 'user' }
  const pending = store.create({ model: 'expenses', values: { amount: record.amount } })
  const result = Object.freeze({ record, revision: 'r1' })
  reply(result)
  reply(null, 'late')
  const saved = await pending
  assert.equal(saved.amount.toFixed(2), '13.25')
  assert.equal(saved.revision, 'r1')
  assert.equal(saved.record.revision, 'user')
  assert.equal(saved.then, undefined)
  assert.equal(JSON.stringify(saved), JSON.stringify(result))
  const page = store.search({ model: 'expenses' })
  const response = Object.freeze({ records: [record], total: 1, revisions: ['r1'] })
  reply(response)
  const rows = await page
  assert.equal(rows.items, rows.records)
  assert.equal(rows.items[0].amount, 13.25)
  assert.equal(JSON.stringify(rows), JSON.stringify(response))
  Object.assign(saved, { id: 'local', amount: 2 })
  assert.equal(saved.id, 'local')
  assert.equal(saved.record.id, 'expense')
  rows.items = rows.records.map(row => row.amount)
  assert.deepEqual(rows.items, [13.25])
  assert.equal(Object.keys(rows).includes('items'), true)
  assert.deepEqual(requests.map(x => x.method), ['create', 'search'])
})

test('preserves errors, unexpected replies and fields already on the envelope', async () => {
  const { store, requests, reply } = setup()
  const write = store.write({})
  reply(null, 'record_conflict')
  await assert.rejects(write, { code: 'record_conflict' })
  for (const result of [null, {}, { record: null }, { record: [] }, { records: [], items: 3 }]) {
    const response = store.search({})
    reply(result)
    assert.equal(await response, result)
  }
  const pending = store.create({})
  const malformed = Object.defineProperty({}, 'record', { get() { throw Error('invalid field') } })
  reply(malformed)
  assert.equal(await pending, malformed)
  assert.equal(requests.length, 7)
})

for (const limit of [200, 500]) {
  test('collect the last record on page two before computing the total, limit ' + limit, async () => {
    const { store, requests, reply } = setup()
    const records = Array.from({ length: limit + 1 }, (_, i) => ({ id: i, amount: 1 }))
    const all = []
    for (;;) {
      const offset = all.length
      const next = store.search({ model: 'expenses', limit, offset })
      reply({ records: records.slice(offset, offset + limit), total: records.length })
      const page = await next
      all.push(...page.records)
      if (all.length === page.total) break
      assert.ok(page.records.length)
    }
    assert.deepEqual(requests.map(x => x.params.offset), [0, limit])
    assert.equal(all.reduce((sum, row) => sum + row.amount, 0), limit + 1)
  })
}

test('editing the first row after sorting uses its own revision', async () => {
  const { store, requests, reply } = setup()
  const result = store.search({ model: 'tasks' })
  reply({ records: [{ id: 'a', rank: 2 }, { id: 'b', rank: 1 }], revisions: ['ra', 'rb'] })
  const page = await result
  const rows = page.records.map((record, i) => ({ record, revision: page.revisions[i] }))
  const [first] = rows.sort((a, b) => a.record.rank - b.record.rank)
  const write = store.write({ model: 'tasks', id: first.record.id, ifRevision: first.revision, values: { done: true } })
  assert.equal(requests[1].params.id, 'b')
  assert.equal(requests[1].params.ifRevision, 'rb')
  reply({ record: { id: 'b', done: true }, revision: 'rb2' })
  assert.equal((await write).record.done, true)
})

test('nested readers preserve real values fields, serialized caches and wire JSON', async () => {
  const schema = JSON.stringify({ collections: {
    expenses: { fields: { amount: { type: 'number' } } },
    settings: { fields: { values: { type: 'json' } } },
  } })
  async function rows(script, model = 'expenses') {
    const { store, reply } = setup('rows.map(r => r.values.amount);' + script, schema)
    const result = store.search({ model })
    const raw = { records: [{ amount: 5 }, { values: null }, { values: 3 }] }
    reply(raw)
    const page = await result
    assert.equal(JSON.stringify(page), JSON.stringify(raw))
    assert.equal(page.records[1].values, null)
    assert.equal(page.records[2].values, 3)
    return page.records[0]
  }
  const row = await rows('')
  assert.equal(row.values.amount, 5)
  row.values.amount = 8
  assert.equal(row.amount, 8)
  row.amount = 12
  assert.equal(row.values.amount, 12)
  assert.equal(JSON.stringify(row), '{"amount":12}')
  const { store, requests, reply } = setup()
  const pending = store.write({ model: 'expenses', id: 'a', values: row.values, ifRevision: 'r1' })
  assert.deepEqual(structuredClone(requests[0].params.values), { amount: 12 })
  reply({ record: { amount: 12 }, revision: 'r2' })
  assert.equal((await pending).record.amount, 12)
  assert.equal((await rows('// localStorage')).values.amount, 5)
  assert.equal((await rows("localStorage.setItem('theme','light')")).values.amount, 5)
  assert.equal((await rows("localStorage.setItem('notes', JSON.stringify(list))")).values, undefined)
  assert.equal((await rows('<script src="main.js"></script>')).values, undefined)
  assert.equal((await rows('', 'settings')).values, undefined)
})
