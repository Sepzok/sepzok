import { it } from 'node:test'
import assert from 'node:assert/strict'
import { MemoryVfs } from './memoryVfs.ts'
import { DurableTree } from './tree.ts'
import { validateBackup } from './appDbTree.ts'
import {
  detectHostCapabilityUse,
  declareDetectedHostCapabilityUse,
} from '../hostCapabilityDeclaration.ts'
import { storeCapsFromApp } from '../runtime/storeBridgeHost.ts'
const fields = {
  title: { type: 'string', required: true },
  done: { type: 'boolean', default: false },
  cover: { type: 'blobRef' },
}
const files = (version = 1, extra = {}) => ({
  'db-schema.json': JSON.stringify({
    version,
    collections: { notes: { fields: { ...fields, ...extra } } },
  }),
})
function fixture() {
  const vfs = new MemoryVfs()
  const tree = new DurableTree(vfs)
  const call = async (
    method: Parameters<typeof tree.runAppObjectStore>[2],
    params = {},
    f = files(),
    t = tree,
  ): Promise<any> =>
    t.runAppObjectStore(
      'app',
      f,
      method,
      { model: 'notes', ...params },
      { read: true, write: true, blob: true },
    )
  return { tree, vfs, call }
}
it('rejects a stale form, allows unrelated edits and deduplicates retries after restart', async () => {
  const { call, vfs } = fixture()
  const first = { operationId: 'op', values: { title: 'one' } }
  const a = await call('create', first)
  assert.equal(a.record.done, false)
  assert.deepEqual(await call('create', first, files(), new DurableTree(vfs)), a)
  await assert.rejects(call('create', { ...first, values: { title: 'other' } }), {
    code: 'record_conflict',
  })
  const b = await call('create', { values: { title: 'two' } })
  const edit = { id: a.record.id, ifRevision: a.revision, values: { done: true } }
  await call('write', edit)
  await assert.rejects(call('write', edit), { code: 'record_conflict' })
  await assert.rejects(call('unlink', edit), { code: 'record_conflict' })
  await call('write', { ...edit, id: b.record.id, ifRevision: b.revision })
  const list = await call('search', { domain: [['done', '=', true]] })
  assert.equal(list.total, 2)
  assert.equal(list.revisions.length, 2)
  assert.equal(list.records[0].__revision, undefined)
})
it('interrupted commits preserve old rows, lost acknowledgements can be retried', async () => {
  const { call, vfs } = fixture()
  await call('create', { values: { title: 'keep' } })
  const commit = vfs.commitHead.bind(vfs)
  vfs.commitHead = async () => {
    throw Error('disk full')
  }
  await assert.rejects(call('create', { values: { title: 'fail' } }), /disk full/)
  assert.equal((await call('search')).total, 1)
  vfs.commitHead = async (...args) => {
    await commit(...args)
    throw Error('lost reply')
  }
  const op = { operationId: 'op', values: { title: 'success' } }
  await assert.rejects(call('create', op), /lost reply/)
  vfs.commitHead = commit
  await call('create', op)
  assert.equal((await call('search')).total, 2)
})
it('fresh installs start at target version, optional changes do not scan rows', async () => {
  const { tree, call, vfs } = fixture()
  await tree.migrateAppDb('app', files(5))
  await call('create', { values: { title: 'old' } }, files(5))
  const changed = files(6, { extra: { type: 'string' } })
  await tree.migrateAppDb('app', changed)
  const read = vfs.readBytes.bind(vfs)
  const paths: string[] = []
  vfs.readBytes = async (p) => {
    paths.push(p)
    return read(p)
  }
  await tree.migrateAppDb('app', changed)
  assert.deepEqual(paths, ['apps/app/db/meta.json'])
  assert.equal((await call('search', {}, changed)).total, 1)
  await assert.rejects(tree.migrateAppDb('app', files(5)))
  await assert.rejects(call('create', { values: { title: 'stale' } }, files(6)))
})
it('a missing attachment or a changed backup fails before restore', async () => {
  const { call, tree } = fixture()
  await assert.rejects(call('create', { values: { title: 'bad', cover: 'bad-ref-1' } }))
  const { blobId } = await call('putBlob', { mime: 'image/png', bytesRef: 'AQID' })
  await call('create', { values: { title: 'image', cover: blobId } })
  const backup = await tree.exportAppDbBackup('app', files())
  assert.ok(backup?.digest)
  await validateBackup(files(), backup, true)
  delete backup.blobs![blobId]
  await assert.rejects(validateBackup(files(), backup, true))
  delete backup.digest
  await assert.rejects(validateBackup(files(), backup, false))
})
it('source-only code cannot grant access and backfill never widens explicit declarations', () => {
  const app = {
    ...files(),
    'main.js': '// sepzok.store.putBlob({})\nwindow.sepzok.store.search({})',
  }
  assert.deepEqual(detectHostCapabilityUse(app)[0].capabilities, ['store_read'])
  assert.deepEqual(storeCapsFromApp({ files: app }), { read: false, write: false, blob: false })
  assert.deepEqual(declareDetectedHostCapabilityUse(app, []), [])
})
it('does not create a blank database after losing a committed head', async () => {
  const { call, tree, vfs } = fixture()
  await call('create', { values: { title: 'keep' } })
  await vfs.delete('apps/app/db/meta.json')
  await assert.rejects(tree.migrateAppDb('app', files()), { code: 'store_corrupt' })
  await assert.rejects(call('search'), { code: 'store_corrupt' })
})
it('preserves an intermediate migration in a compatible jump and never commits a preview', async () => {
  const { call, tree } = fixture()
  await call('create', { values: { title: 'before' } })
  const target = {
    ...files(3, { extra: { type: 'string' } }),
    'db-migrations/2.js':
      "globalThis.APP_DB_MIGRATIONS={2:{up:function(s){s.collections.notes[0].title='after';return s}}}",
  }
  await tree.runAppDbMigrationTo('app', target, 3)
  assert.equal((await call('search')).records[0].title, 'before')
  await tree.migrateAppDb('app', target)
  assert.equal((await call('search', {}, target)).records[0].title, 'after')
})
it('rejects invalid defaults before saving', async () => {
  const { call } = fixture()
  for (const value of [null, '  ', false])
    await assert.rejects(
      call(
        'create',
        { values: {} },
        files(1, { title: { type: 'string', required: true, default: value } }),
      ),
      { code: 'store_schema_mismatch' },
    )
})
it('restarts a snapshot after two independent commits retire its original objects', async () => {
  const { call, tree, vfs } = fixture()
  await call('create', { values: { title: 'first' } })
  const other = new DurableTree(vfs)
  const read = vfs.readBytes.bind(vfs)
  let interleave = true
  vfs.readBytes = async (path) => {
    if (interleave && path.includes('/objects/')) {
      interleave = false
      for (const title of ['next', 'last'])
        await call('create', { values: { title } }, files(), other)
    }
    return read(path)
  }
  const backup = await tree.exportAppDbBackup('app', files())
  assert.equal(backup?.collections.notes.length, 3)
})
it('recovers interrupted package and storage replacement without rolling back later records', async () => {
  const { beginRecordRestore, recoverRecordRestores } = await import('./recordRestore.ts')
  const { call, tree, vfs } = fixture()
  const app = {
    id: 'app',
    name: 'prior',
    entry: 'index.html',
    description: '',
    messages: [],
    updatedAt: 1,
    createdAt: 1,
    files: { ...files(), 'index.html': 'before' },
  }
  await tree.putApp(app)
  await tree.replaceAppStorage('app', { note: 'before' })
  await call('create', { values: { title: 'first' } })
  const journal = await beginRecordRestore(tree, 'app')
  await tree.putApp({ ...app, files: { ...files(), 'index.html': 'after' } })
  await tree.replaceAppStorage('app', { note: 'after' })
  await call('create', { values: { title: 'concurrent' } })
  const payload = await tree.exportAppDbBackup('app', files())
  await assert.rejects(tree.importAppDbBackup('app', payload!, journal), {
    code: 'record_conflict',
  })
  const boot = new DurableTree(vfs)
  await recoverRecordRestores(boot)
  assert.equal((await boot.getApp('app'))?.files['index.html'], 'before')
  assert.deepEqual(await boot.getAppStorageSnapshot('app'), { note: 'before' })
  assert.equal((await call('search')).total, 2)
})

it('leaves existing apps on their original API and marks only a new workspace', async () => {
  const { prepareRecords } = await import('../agent/tools/execute/gateTools.ts')
  for (const startedUsable of [true, false]) {
    const workspace = {
      startedUsable,
      meta: {
        requestedCapabilities: [{ connectionId: 'sepzok-session', capabilities: ['session_data'] }],
      },
      files: {
        ...files(),
        'main.js':
          "sepzok.session.search({model:'note.note'}); sepzok.store.search({collection:'notes'})",
      },
    } as unknown as Parameters<typeof prepareRecords>[0]
    prepareRecords(workspace)
    assert.equal(workspace.meta.recordContractVersion, startedUsable ? undefined : 1)
    assert.equal(workspace.meta.requestedCapabilities?.length, 1)
  }
})

it('admits one restore and avoids resurrecting a deleted app during journal replay', async () => {
  const { beginRecordRestore, recoverRecordRestores } = await import('./recordRestore.ts')
  for (const all of [true, false]) {
    const { tree, vfs } = fixture()
    await tree.putApp({
      id: 'app',
      name: 'old',
      entry: 'index.html',
      description: '',
      messages: [],
      updatedAt: 1,
      createdAt: 1,
      files: { ...files(), 'index.html': 'before' },
    })
    const attempts = await Promise.allSettled([
      beginRecordRestore(tree, 'app'),
      beginRecordRestore(new DurableTree(vfs), 'app'),
    ])
    assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
    if (all) await tree.clearAllWorks()
    else await tree.deleteApp('app')
    const boot = new DurableTree(vfs)
    await recoverRecordRestores(boot)
    assert.equal(await boot.getApp('app'), undefined)
  }
})
it('can retry a first restore after a failed head replacement', async () => {
  const { beginRecordRestore } = await import('./recordRestore.ts')
  const { tree, vfs } = fixture()
  await tree.putApp({
    id: 'app',
    name: 'old',
    entry: 'index.html',
    description: '',
    messages: [],
    updatedAt: 1,
    createdAt: 1,
    files: { ...files(), 'index.html': 'before' },
  })
  const payload = { schemaVersion: 1, collections: { notes: [{ id: 'item', title: 'restored' }] } }
  const journal = await beginRecordRestore(tree, 'app')
  const commit = vfs.commitHead.bind(vfs)
  vfs.commitHead = async (a, b, c) => {
    if (c !== null) throw Error('disk full')
    return commit(a, b, c)
  }
  await assert.rejects(tree.importAppDbBackup('app', payload, journal), /disk full/)
  await journal.cancel()
  vfs.commitHead = commit
  const old = await tree.exportAppDbBackup('app', files())
  assert.equal(old?.collections.notes.length, 0)
  const retry = await beginRecordRestore(tree, 'app')
  await tree.importAppDbBackup('app', payload, retry)
  await retry.finish()
  assert.equal((await tree.exportAppDbBackup('app', files()))?.collections.notes.length, 1)
})

it('keeps a never-opened v1 app usable if restoring v2 runs out of space', async () => {
  const { beginRecordRestore } = await import('./recordRestore.ts')
  const { tree, vfs } = fixture()
  const app = {
    id: 'app',
    name: 'old',
    entry: 'index.html',
    description: '',
    messages: [],
    updatedAt: 1,
    createdAt: 1,
    files: { ...files(), 'index.html': 'old' },
  }
  await tree.putApp(app)
  const journal = await beginRecordRestore(tree, 'app')
  await tree.putApp({ ...app, files: { ...files(2), 'index.html': 'new' } })
  const commit = vfs.commitHead.bind(vfs)
  vfs.commitHead = async (a, b, c) => {
    if (c !== null) throw Error('disk full')
    return commit(a, b, c)
  }
  const backup = { schemaVersion: 2, collections: { notes: [{ id: 'one', title: 'new' }] } }
  await assert.rejects(tree.importAppDbBackup('app', backup, journal), /disk full/)
  await journal.cancel()
  vfs.commitHead = commit
  const boot = new DurableTree(vfs)
  const original = await boot.getApp('app')
  assert.equal(original?.files['index.html'], 'old')
  assert.equal((await boot.exportAppDbBackup('app', original!.files))?.schemaVersion, 1)
})

it('finishes a failed first-install rollback on restart', async () => {
  const { beginRecordRestore, recoverRecordRestores } = await import('./recordRestore.ts')
  const { tree, vfs } = fixture()
  const journal = await beginRecordRestore(tree, 'app')
  await tree.putApp({
    id: 'app',
    name: 'new',
    entry: 'index.html',
    description: '',
    messages: [],
    updatedAt: 1,
    createdAt: 1,
    files: { ...files(), 'index.html': 'new' },
  })
  const remove = vfs.rmrf.bind(vfs)
  vfs.rmrf = async (path) => {
    if (path === 'apps/app') throw Error('busy')
    await remove(path)
  }
  await assert.rejects(journal.cancel(), /busy/)
  vfs.rmrf = remove
  assert.ok(await vfs.exists('record-restores/app/db/meta.json'))
  const boot = new DurableTree(vfs)
  await recoverRecordRestores(boot)
  assert.equal(await boot.getApp('app'), undefined)
  assert.equal(await vfs.exists('record-restores/app/db/meta.json'), false)
})

it('reuses only immutable snapshots with matching schema and digest requirements', async () => {
  const { prepareRestoreSnapshot } = await import('./appDbTree.ts')
  const { tree, call } = fixture()
  await call('create', { values: { title: 'before' } })
  const data = (await tree.exportAppDbBackup('app', files()))!
  const pending = prepareRestoreSnapshot(files(), data, true)
  const row = data.collections.notes![0] as { title: string }
  row.title = 'after'
  const snapshot = await pending
  const saved = snapshot.collections.notes![0] as { title: string }
  assert.equal(saved.title, 'before')
  assert.ok(Object.isFrozen(saved))
  assert.equal(await prepareRestoreSnapshot(files(), snapshot, true), snapshot)
  await assert.rejects(prepareRestoreSnapshot(files(), data, true))
  const stricter = files(1, { category: { type: 'string', required: true } })
  await assert.rejects(prepareRestoreSnapshot(stricter, snapshot, true))
  const unsigned = await prepareRestoreSnapshot(files(), { ...snapshot, digest: undefined }, false)
  await assert.rejects(prepareRestoreSnapshot(files(), unsigned, true))
})

it('keeps late retries idempotent without storing record contents in receipts', async () => {
  const { call, tree, vfs } = fixture()
  const params = { values: { title: 'private' }, operationId: 'first' }
  const created = await call('create', params)
  for (let i = 0; i < 257; i++) await call('create', { values: { title: String(i) }, operationId: String(i) })
  assert.deepEqual(await call('create', params), created)
  const { record, revision } = created
  const edit = { model: 'notes', id: record.id, ifRevision: revision, values: { done: true }, operationId: 'edit' }
  const write = () => tree.runAppObjectStore('app', files(), 'write', edit, { read: false, write: true, blob: false })
  const updated = await write() as typeof created
  assert.deepEqual(updated.record, { id: record.id, done: true })
  assert.deepEqual(await write(), updated)
  await call('unlink', { id: record.id, ifRevision: updated.revision })
  await assert.rejects(call('create', params), { code: 'record_conflict' })
  await assert.rejects(write(), { code: 'record_conflict' })
  const { recordTransaction } = await import('./recordTransaction.ts')
  await recordTransaction(vfs, 'app', null, async view => {
    const buckets = await view.list('apps/app/db/dedupe')
    assert.ok(buckets.length > 0 && buckets.length <= 256)
    for (const key of buckets) {
      const bytes = await view.readBytes('apps/app/db/dedupe/' + key)
      assert.doesNotMatch(new TextDecoder().decode(bytes!), /private|title|done/)
    }
  }, 'backup')
})

it('retries an interrupted cleanup on the next commit without touching staged or live files', async () => {
  const { call, vfs } = fixture()
  const meta = 'apps/app/db/meta.json'
  const objects = 'apps/app/db/objects/'
  const head = async () => JSON.parse(new TextDecoder().decode((await vfs.readBytes(meta))!))
  const create = (title: string) => call('create', { values: { title } }, files(), new DurableTree(vfs))
  await create('one')
  await create('two')
  const old = (await head()).retired[0]
  const otherWriter = objects + crypto.randomUUID()
  await vfs.writeBytes(otherWriter, new Uint8Array([1]))
  const remove = vfs.delete.bind(vfs)
  let failed = false
  vfs.delete = async path => {
    if (!failed && path === objects + old) {
      failed = true
      throw Error('interrupted delete')
    }
    return remove(path)
  }
  await create('three')
  assert.ok(failed)
  assert.ok(await vfs.exists(objects + old))
  assert.ok((await head()).cleanup.includes(old))
  await create('four')
  assert.equal(await vfs.exists(objects + old), false)
  await create('five')
  assert.ok(!(await head()).cleanup.includes(old))
  assert.ok(await vfs.exists(otherWriter))
  const snapshot = await new DurableTree(vfs).exportAppDbBackup('app', files())
  assert.equal(snapshot?.collections.notes.length, 5)
})

it('cleans its own temporary heads on both initialization and update conflicts', async () => {
  for (const initial of [true, false]) {
    const { vfs, call } = fixture()
    const create = () => call('create', { values: { title: 'note' } })
    if (!initial) await create()
    const dir = 'apps/app/db'
    await vfs.mkdir(dir)
    await vfs.writeBytes(dir + '/other.tmp', new Uint8Array([7]))
    vfs.commitHead = async () => false
    await assert.rejects(create(), { code: 'record_conflict' })
    assert.deepEqual((await vfs.list(dir)).filter(name => name.endsWith('.tmp')), ['other.tmp'])
  }
})
