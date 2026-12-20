import { it } from 'node:test'
import assert from 'node:assert/strict'
import { MemoryVfs } from './memoryVfs.ts'
import { DurableTree } from './tree.ts'
import { RECORDS_V2_JS, RECORDS_V2_SCHEMA, STARTER_RECORDS_JS, STARTER_RECORD_SCHEMA } from './starterRecords.ts'
import { prepareRecords } from '../agent/tools/execute/gateTools.ts'
import { createWorkspace } from '../agent/tools/workspace.ts'
import { buildEmptyApp } from './emptyApp.ts'
import { filesWithoutPrefabStarterOverlay } from '../studio/emptyStarter.ts'
import { validateBackup } from './appDbTree.ts'

const files = { 'db-schema.json': RECORDS_V2_SCHEMA, 'index.html': '<p>example</p>' }
const caps = { read: true, write: true, blob: true }
function setup() {
  const disk = new MemoryVfs()
  const tree = new DurableTree(disk)
  const open = (appId = 'app', allowed = caps) => {
    const recordsV2 = (p: Record<string, unknown>) => tree.runAppObjectStore(appId, files, 'recordsV2', p, allowed)
    const win = { sepzok: { store: { recordsV2 } }, addEventListener() {} }
    return new Function('window', RECORDS_V2_JS + '\nreturn window.records')(win)
  }
  return { tree, disk, open, api: open() }
}

it('keeps both prefab generations blank and only prepares requested capabilities', () => {
  const starter = buildEmptyApp({ name: 'demo', hint: '' })
  for (const script of [STARTER_RECORDS_JS, RECORDS_V2_JS]) {
    const initial = { ...starter.files, 'shared/records.js': script }
    assert.deepEqual(filesWithoutPrefabStarterOverlay(initial), {})
    const prepare = (js: string, test = '', path = 'tests/ui.js') => {
      const ws = createWorkspace(initial, { name: 'demo', entry: 'index.html', description: '' })
      ws.files['main.js'] = js
      if (test) ws.files[path] = test
      prepareRecords(ws)
      return ws
    }
    assert.equal(prepare('1+1').files['db-schema.json'], undefined)
    assert.equal(prepare('appRecords.list()').files['db-schema.json'],
      script === STARTER_RECORDS_JS ? STARTER_RECORD_SCHEMA : RECORDS_V2_SCHEMA)
    if (script !== RECORDS_V2_JS) continue
    for (const path of ['tests/ui.js', './tests/ui.js', '/tests/ui.js']) {
      const testOnly = prepare('1+1', 'records.add({}); sepzok.store.create({})', path)
      assert.equal(testOnly.files['db-schema.json'], undefined)
      const reader = prepare('records.list()', 'records.add({}); sepzok.store.create({})', path)
      assert.deepEqual(reader.meta.requestedCapabilities?.find(c => c.connectionId === 'sepzok-store')?.capabilities, ['store_read'])
    }
    const detected = (code: string) => prepare(code).meta.requestedCapabilities?.find(c => c.connectionId === 'sepzok-store')?.capabilities
    assert.equal(detected('const c = records.cache; c.set("temp",1); const f=records.files; f.pick()'), undefined)
    assert.deepEqual(detected("records.add({'attachments':[input.files[0]]})"), ['store_write','store_blob'])
    assert.equal(detected('records.cache.set("temp",1)'), undefined)
    assert.deepEqual(detected('const orders = records.table("orders"); orders.sum("amount")'), ['store_read'])
    assert.deepEqual(detected('records.state.set("key", 0)'), ['store_write'])
    assert.deepEqual(detected('records.files.list()'), ['store_blob'])
    assert.deepEqual(detected('records.add({attachments:[file]}); records.list()'), ['store_read','store_write','store_blob'])
    assert.deepEqual(detected('records.table("users").list(); records.drafts.remove("x")'), ['store_read','store_write'])
  }
})

it('isolates tables, keys, files and caches; allows evolving fields and rejects stale writes', async () => {
  const { api, open } = setup()
  await api.state.set('a', 0)
  await api.settings.set('a', false)
  await api.drafts.set('a', { body: 'text' })
  api.cache.set('a', 9)
  assert.equal(await open().state.get('a', 1), 0)
  assert.equal(await open().settings.get('a', true), false)
  assert.deepEqual(await open().drafts.get('a'), { body: 'text' })
  assert.equal(open().cache.get('a'), undefined)
  await api.drafts.remove('a')
  assert.equal(await api.drafts.get('a', 'empty'), 'empty')
  assert.equal(await open('other').state.get('a', 1), 1)
  const user = await api.table('客户').add({ name: '李', count: 3 })
  const orders = api.table('订单')
  const sale = await orders.add({ customerId: user.id, price: 24 })
  await orders.update(sale, { price: 30, category: 'food' })
  assert.equal(await orders.sum('price', { where: { customerId: user.id } }), 30)
  assert.equal((await orders.get(sale.id)).category, 'food')
  assert.equal(await api.count(), 0)
  await assert.rejects(orders.remove(sale), { code: 'record_conflict' })
  await assert.rejects(open('app', { ...caps, write: false }).state.set('a', 2), { code: 'store_capability_denied' })
  await assert.rejects(open('app', { ...caps, blob: false }).add({ attachments: [new Blob(['x'])] }), { code: 'store_capability_denied' })
})

it('bounds default page body reads and uses deterministic order for tied dates', async () => {
  const { disk, api } = setup()
  for (let i = 0; i < 105; i++) await api.add({ title: String(i), amount: i, createdAt: 4 })
  let reads = 0
  const read = disk.readBytes.bind(disk)
  disk.readBytes = path => { reads++; return read(path) }
  const page = await api.page({ offset: 4, limit: 3 })
  assert.equal(page.total, 105)
  assert.deepEqual(page.records.map((r: { title: string }) => r.title), ['100', '99', '98'])
  assert.ok(reads <= 7, 'one head, two indexes, only the requested bodies: ' + reads)
  assert.equal((await api.list()).length, 105)
  await api.remove(page.records[0])
  assert.equal(await api.sum('amount'), 5360)
})

it('commits a file over 16 MiB with its row and restores shared references and revisions', async () => {
  const { api, tree, open } = setup()
  await tree.putApp({ id: 'app', name: 'notes', entry: 'index.html', files, description: '', messages: [], createdAt: 1, updatedAt: 1 })
  const data = new Uint8Array(16 * 1024 * 1024 + 1)
  data[data.length - 1] = 21
  const file = new File([data], 'travel.mp4', { type: 'video/mp4' })
  const first = await api.add({ title: 'one', attachments: [file] })
  const [ref] = first.attachments
  const second = await api.table('notes').add({ attachments: [ref] })
  await assert.rejects(api.files.remove(ref), /引用/)
  await api.remove(first)
  const bytes = new Uint8Array(await (await open().files.blob(ref)).arrayBuffer())
  assert.equal(bytes.length, data.length)
  assert.equal(bytes.at(-1), 21)
  const backup = (await tree.exportAppDbBackup('app', files))!
  assert.equal(Object.keys(backup.blobs!).length, 17)
  const bad = { ...backup, digest: undefined, blobs: { ...backup.blobs } }
  delete bad.blobs[Object.keys(bad.blobs)[0]!]
  await assert.rejects(tree.importAppDbBackup('app', bad))
  assert.equal((await api.files.list()).length, 1)
  await api.table('notes').remove(second)
  assert.equal((await api.files.list()).length, 0)
  await tree.importAppDbBackup('app', backup)
  await assert.rejects(api.table('notes').remove(second), { code: 'record_conflict' })
  assert.equal((await api.files.blob(ref)).size, data.length)
  const [restored] = await api.table('notes').list()
  await api.table('notes').remove(restored)
  assert.deepEqual(await api.files.list(), [])
})

it('does not publish incomplete files; retries the same content once and preserves independent files', async () => {
  const { api, tree, disk } = setup()
  const item = await api.files.save(new File(['abc'], 'x.txt'))
  const renamed = await api.files.rename(item, 'y.txt')
  await assert.rejects(api.files.remove(item), { code: 'record_conflict' })
  const upload = new File(['photo'], 'photo.jpg')
  const call = (file: File) => tree.runAppObjectStore('app', files, 'recordsV2',
    { op: 'add', operationId: 'same', table: 'records', values: { attachments: [file, renamed] } }, caps)
  const write = disk.writeBytes.bind(disk)
  disk.writeBytes = async (path, data) => {
    if (path.includes('/objects/') && data.length === 5) throw Error('disk full')
    return write(path, data)
  }
  await assert.rejects(call(upload), /disk full/)
  disk.writeBytes = write
  assert.equal(await api.count(), 0)
  assert.equal((await api.files.list()).length, 1)
  const saved = await call(upload)
  assert.deepEqual(await call(upload), saved)
  await assert.rejects(call(new File(['other'], 'photo.jpg')), { code: 'record_conflict' })
  await api.remove(saved)
  assert.deepEqual(await api.files.list(), [renamed])
  await api.files.remove(renamed)
  const backup = (await tree.exportAppDbBackup('app', files))!
  await validateBackup(files, backup, true)
  assert.equal(backup.blobs, undefined)
})

it('converts legacy rows before publishing a new schema', async () => {
  const { tree } = setup()
  const before = { 'db-schema.json': STARTER_RECORD_SCHEMA }
  await tree.runAppObjectStore('app', before, 'create', { model: 'records', values: { title: 'prior' } }, caps)
  const next = { 'db-schema.json': JSON.stringify({ ...JSON.parse(RECORDS_V2_SCHEMA), version: 2 }) }
  const call = (op: string, p = {}) => tree.runAppObjectStore('app', next, 'recordsV2', { op, table: 'records', ...p }, caps) as Promise<any>
  for (const preview of [true, false])
    assert.deepEqual(await tree.migrateAppDb('app', next, preview), { changed: true, from: 1, to: 2 })
  const [row] = (await call('page')).records
  assert.equal(row.title, 'prior')
  assert.ok(row.revision)
  const updated = await call('update', { id: row.id, revision: row.revision, values: { title: 'new' } })
  assert.equal(updated.title, 'new')
  await call('remove', { id: updated.id, revision: updated.revision })
  assert.equal((await call('page')).total, 0)
})

it('keeps insertion order on ties and reclaims managed files with record-only access', async () => {
  const { api, open } = setup()
  const first = await api.add({ title: 'one', createdAt: 10, attachments: [new File(['x'], 'x.txt')] })
  const last = await api.add({ title: 'two', createdAt: 10 })
  const edited = await api.update(first, { title: 'edited' })
  assert.equal((await api.page()).records[0].id, last.id)
  await open('app', { ...caps, blob: false }).remove(edited)
  assert.deepEqual(await api.files.list(), [])
})

it('keeps file names and MIME valid across backup', async () => {
  const { api, tree } = setup()
  const file = await api.files.save(new File(['abc'], 'a.txt', { type: ' text/plain ' }))
  assert.equal(file.mime, 'text/plain')
  await assert.rejects(api.files.rename(file, 'bad\nname'))
  await assert.rejects(api.files.save(new File(['x'], ' ')))
  const backup = await tree.exportAppDbBackup('app', files)
  const row = backup?.collections.sz_files?.[0]
  assert.ok(row && typeof row === 'object' && 'name' in row)
  assert.equal(row.name, 'a.txt')
})

it('streams export chunks and cancels interrupted exports', async () => {
  const { installFilesBridge } = await import('../runtime/filesBridge.ts')
  let receive: any
  const win: any = { addEventListener(_type: string, fn: unknown) { receive = fn } }
  const calls: string[] = []
  let interrupt = false
  const host = { postMessage({ method, id, params }: any) {
    calls.push(method)
    if (method === 'append') assert.ok(atob(params.base64).length <= 256 * 1024)
    receive({ source: host, data: { source: 'sepzok-files', type: 'response', id, result: { id: 'demo' },
      error: interrupt && method === 'append' ? 'interrupted' : undefined } })
  } }
  new Function('window', 'parent', installFilesBridge().replace(/<\/?script>/g, ''))(win, host)
  const blob = new Blob([new Uint8Array(524289)])
  blob.arrayBuffer = () => { throw Error('whole file') }
  await win.sepzok.files.save({ name: 'demo', blob })
  assert.deepEqual(calls.splice(0), ['begin','append','append','append','finish'])
  await win.sepzok.files.save({ name: 'demo', dataUrl: 'data:text/plain;base64,YQ==' })
  assert.deepEqual(calls.splice(0), ['begin','append','finish'])
  interrupt = true
  await assert.rejects(win.sepzok.files.save({ name: 'demo', blob }), /interrupted/)
  assert.deepEqual(calls, ['begin','append','cancel'])
})

it('releases independent ownership when a diary deletes the file before its entry', async () => {
  const { api } = setup()
  const saved = await api.files.save(new File(['photo'], 'blue.png'))
  const one = await api.add({ attachments: [saved] })
  const two = await api.table('notes').add({ attachments: [saved] })
  await api.files.remove(one.attachments[0])
  await api.remove(one)
  assert.equal(await (await api.files.blob(saved)).text(), 'photo')
  await api.table('notes').remove(two)
  assert.deepEqual(await api.files.list(), [])
})

it('uses one isolated preview store per UI suite and respects explicit grants', async () => {
  const { previewStore } = await import('../agent/previewStore.ts')
  assert.equal(previewStore(files, []), undefined)
  const make = (write: boolean) => previewStore(files, [{
    connectionId: 'sepzok-store', capabilities: write ? ['store_read','store_write'] : ['store_read'],
  }])!
  function request(store: ReturnType<typeof make>, op: string) {
    return new Promise<{code?: string; result?: unknown}>(resolve => {
      const frame = { postMessage: resolve } as unknown as Window
      const data = { source: 'sepzok-store', type: 'request', id: 1, method: 'recordsV2',
        params: { op, space: 'drafts', key: 'key', value: 27 } }
      store(frame, { source: frame, data } as MessageEvent)
    })
  }
  const store = make(true)
  assert.equal((await request(store, 'set')).result, true)
  assert.deepEqual((await request(store, 'value')).result, {found:true, value:27})
  assert.deepEqual((await request(make(true), 'value')).result, {found:false})
  assert.equal((await request(make(false), 'set')).code, 'store_capability_denied')
})

it('redacts prior fields even on a retry after revocation and rejects retries after deletion', async () => {
  const { tree } = setup()
  const call = (params: Record<string, unknown>, read = true): Promise<any> =>
    tree.runAppObjectStore('app', files, 'recordsV2', { table: 'records', ...params }, { ...caps, read })
  const add = { op: 'add', operationId: 'first', values: { title: 'private', done: false } }
  const row = await call(add, false)
  assert.equal(row.title, 'private')
  const patch = { op: 'update', operationId: 'patch', id: row.id, revision: row.revision, values: { done: true } }
  const saved = await call(patch)
  assert.equal(saved.title, 'private')
  assert.deepEqual(await call(patch, false), { id: row.id, revision: saved.revision, done: true })
  await assert.rejects(call(add), { code: 'record_conflict' })
  await call({ op: 'remove', id: row.id, revision: saved.revision })
  await assert.rejects(call(patch), { code: 'record_conflict' })
  assert.equal(await call({ op: 'count' }), 0)
})
