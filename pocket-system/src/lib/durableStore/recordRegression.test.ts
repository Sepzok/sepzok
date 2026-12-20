import assert from 'node:assert/strict'
import { it } from 'node:test'
import { MemoryVfs } from './memoryVfs.ts'
import { runStoreMethod, type DbSchema } from './appObjectStore.ts'
import { exportAppDbForBackup } from './appDbTree.ts'
import { hostBridgeFinishBlockReason } from '../agent/hostBridgeContract.ts'
import { migrateAppDbOnVfs } from '../appDbHost.ts'

const schema: DbSchema = {
  version: 1,
  collections: { tasks: { fields: { done: { type: 'boolean' } } } },
}
const files = { 'db-schema.json': JSON.stringify(schema) }
const caps = { read: true, write: true, blob: true }
function fixture() {
  const vfs = new MemoryVfs()
  const run = (
    method: Parameters<typeof runStoreMethod>[3],
    p: Record<string, unknown>,
    version = 1,
  ) =>
    runStoreMethod(
      vfs,
      'example',
      { ...schema, version },
      method,
      { collection: 'tasks', ...p },
      caps,
    )
  return { vfs, run }
}
it('read-only Studio application finishes without extra capabilities', () => {
  assert.equal(
    hostBridgeFinishBlockReason({
      files: { 'main.js': 'window.sepzok.store.search({model:"tasks"})' },
      requestedCapabilities: [{ connectionId: 'sepzok-store', capabilities: ['store_read'] }],
    }),
    null,
  )
})
it('array and object query have identical results', async () => {
  const { run } = fixture()
  for (const done of [true, false]) await run('create', { values: { done } })
  const query = (domain: unknown) => run('search', { domain })
  const rows = (await query({ done: false })) as { total: number }
  assert.equal(rows.total, 1)
  assert.deepEqual(await query([['done', '=', false]]), rows)
})
for (const method of ['create', 'write', 'unlink', 'putBlob'] as const) {
  it(method + ' cannot mutate a mismatched database', async () => {
    const { run } = fixture()
    const { record } = (await run('create', { values: { done: true } })) as {
      record: { id: string }
    }
    await assert.rejects(
      run(
        method,
        { id: record.id, values: { done: false }, mime: 'image/png', bytesRef: 'AQID' },
        2,
      ),
      { code: 'store_schema_mismatch' },
    )
    assert.deepEqual(await run('read', { id: record.id }), { record })
  })
}
it('failed attachment read cannot produce an apparently complete export', async () => {
  const { vfs, run } = fixture()
  await run('putBlob', { mime: 'image/png', bytesRef: 'AQID' })
  const read = vfs.readBytes.bind(vfs)
  vfs.readBytes = async (path) => {
    if (path.includes('/blobs/')) throw new Error('IO fault')
    return read(path)
  }
  await assert.rejects(exportAppDbForBackup(vfs, 'example', files), /IO fault/)
})
it('reopen at same version never reads rows or writes meta', async () => {
  const { vfs, run } = fixture()
  await run('create', { values: { done: true } })
  await migrateAppDbOnVfs(vfs, 'example', files)
  const read = vfs.readBytes.bind(vfs)
  vfs.readBytes = async (path) => {
    assert.ok(!path.includes('/collections/'))
    return read(path)
  }
  vfs.writeBytes = async () => {
    assert.fail('unexpected write')
  }
  assert.equal((await migrateAppDbOnVfs(vfs, 'example', files)).changed, false)
})

it('sorts before pagination, preserving revisions for edits and deletes', async () => {
  const { writeCollectionRows } = await import('./appObjectStore.ts')
  const vfs = new MemoryVfs()
  const db: DbSchema = { version: 1, collections: { tasks: { fields: { at: { type: 'number' } } } } }
  const run = (op: 'search' | 'write' | 'unlink', params: Record<string, unknown>) =>
    runStoreMethod(vfs, 'example', db, op, { model: 'tasks', ...params }, caps)
  const rows = Array.from({ length: 501 }, (_, at) => ({ id: String(at), at }))
  await writeCollectionRows(vfs, 'example', 'tasks', rows)
  const search = async (params: Record<string, unknown>) =>
    await run('search', params) as { records: { id: string }[]; revisions: string[]; total: number }
  const sort = [['at', 'desc']]
  const first = await search({ sort, limit: 500 })
  assert.equal(first.records[0]?.id, '500')
  assert.equal((await search({ sort, offset: 200 })).records[0]?.id, '300')
  assert.deepEqual((await search({ sort, offset: 500 })).records.map(r => r.id), ['0'])
  assert.equal((await search({ sort: [['unknown', 'desc']] })).records[0]?.id, '0')
  const old = { id: '500', ifRevision: first.revisions[0] }
  await run('write', { ...old, values: { at: 600 } })
  await assert.rejects(run('unlink', old), { code: 'record_conflict' })
  const current = await search({ sort })
  await run('unlink', { id: '500', ifRevision: current.revisions[0] })
  assert.equal((await search({ sort })).total, 500)
  assert.equal((await search({ sort })).records[0]?.id, '499')
})
