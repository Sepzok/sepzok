import assert from 'node:assert/strict'
import { it } from 'node:test'
import { gunzipSync, unzipSync, zipSync } from 'fflate'
import { DurableTree } from '../durableStore/tree.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { prepareRestoreSnapshot } from '../durableStore/appDbTree.ts'
import { openBinaryBackup, saveBinaryBackup } from './binaryBundle.ts'
import { indexZip, writeZip } from './archiveZip.ts'
import { buildBackupZip } from './backupBundle.ts'
import { USER_BACKUP_FORMAT, gzipUserBackup, type UserBackupDocument } from './userBackup.ts'

const files = {
  'index.html': 'test',
  'db-schema.json': JSON.stringify({ version: 1, collections: {
    notes: { fields: { photo: { type: 'blobRef' } } },
  } }),
}
const app = { id: 'test', name: 'Notes', entry: 'index.html', files, messages: [], description: '', updatedAt: 1, createdAt: 1 }
const doc = { format: USER_BACKUP_FORMAT, version: 4, exportedAt: new Date().toISOString(), apps: [] } as UserBackupDocument

function installSink(t: import('node:test').TestContext) {
  const chunks: Buffer[] = []
  const calls: string[] = []
  const globals = globalThis as Record<string, unknown>
  for (const [k, v] of Object.entries({
    location: { hostname: 'appassets.androidplatform.net' },
    window: {
      __sepzokHostBridgeToken: 'test',
      SepzokAndroid: {
        savePublicFileRpc(_token: string, method: string, raw: string) {
          calls.push(method)
          if (method === 'append') chunks.push(Buffer.from(JSON.parse(raw).base64, 'base64'))
          return JSON.stringify({ ok: true, body: { id: 'test' } })
        },
      },
    },
  })) {
    const prev = globals[k]
    globals[k] = v
    t.after(() => { if (prev === undefined) delete globals[k]; else globals[k] = prev })
  }
  return { calls, chunks }
}

async function archive(t: import('node:test').TestContext) {
  const { chunks, calls } = installSink(t)
  const tree = new DurableTree(new MemoryVfs())
  await tree.putApp(app)
  await tree.runAppObjectStore(app.id, files, 'putBlob', { mime: 'image/png', bytesRef: 'AQID' },
    { read: true, write: true, blob: true })
  await saveBinaryBackup('test.zip', async emit => {
    const apps = []
    for (const id of ['test', 'other']) {
      const i = apps.length
      const data = await tree.exportAppDbBackup(app.id, files, (key, bytes) => emit(i, key, bytes))
      assert.ok(data)
      await assert.rejects(prepareRestoreSnapshot(files, data, true))
      apps.push({ recordData: 'included', package: { app: { ...app, id } }, localAppId: id, appDb: data })
    }
    return { ...doc, apps } as UserBackupDocument
  })
  assert.equal(calls.at(-1), 'finish')
  return { bytes: Buffer.concat(chunks), tree }
}

it('round trips STORE parts through selection, frozen snapshots, and atomic slice writes', async t => {
  const { bytes, tree } = await archive(t)
  const files = unzipSync(bytes)
  const json = JSON.parse(new TextDecoder().decode(gunzipSync(files['apps/0.gz'])))
  assert.equal(JSON.stringify(json).includes('AQID'), false)
  const blob = new Blob([bytes])
  blob.arrayBuffer = async () => { throw Error('whole archive read') }
  const bundle = await openBinaryBackup(blob)
  assert.equal(bundle.manifest.version, 3)
  const choice = await bundle.select(new Set(['apps/0.gz']))
  const snapshot = choice.apps[0].appDb!
  assert.ok(Object.isFrozen(snapshot))
  const vfs = tree.vfs
  const commit = vfs.commitHead!.bind(vfs)
  const old = await tree.exportAppDbBackup(app.id, app.files)
  vfs.commitHead = async () => { throw Error('interrupted') }
  await assert.rejects(tree.importAppDbBackup(app.id, snapshot), /interrupted/)
  vfs.commitHead = commit
  assert.deepEqual(await tree.exportAppDbBackup(app.id, app.files), old)
  await tree.importAppDbBackup(app.id, snapshot)
  await tree.importAppDbBackup(app.id, snapshot)
  assert.deepEqual(await tree.exportAppDbBackup(app.id, app.files), old)
})

it('rejects corruption in the second selected app before install and skips unselected content', async t => {
  const { bytes } = await archive(t)
  const entries = unzipSync(bytes)
  const key = Object.keys(entries).find(k => k.startsWith('parts/1/'))!
  entries[key][0] ^= 1
  const open = () => openBinaryBackup(new Blob([new Uint8Array(zipSync(entries, { level: 0 }))]))
  const bundle = await open()
  await assert.rejects(bundle.select(new Set(['apps/0.gz', 'apps/1.gz'])))
  assert.equal((await bundle.select(new Set(['apps/0.gz']))).apps.length, 1)
  delete entries[key]
  await assert.rejects(open())
})

it('cancels partial exports on a source error', async t => {
  const { calls } = installSink(t)
  await assert.rejects(saveBinaryBackup('test.zip', async emit => {
    await emit(0, 'abcdefgh', Uint8Array.of(1))
    throw Error('source changed')
  }), /source changed/)
  assert.equal(calls.at(-1), 'cancel')
  assert.ok(!calls.includes('finish'))
})

it('rejects duplicate names, bad offsets and truncation', async () => {
  await assert.rejects(writeZip(async () => {}, async put => {
    await put('x', Uint8Array.of(1))
    await put('x', Uint8Array.of(2))
  }))
  const bytes = new Uint8Array(zipSync({ x: Uint8Array.of(1), y: Uint8Array.of(2) }, { level: 0 }))
  await assert.rejects(indexZip(new Blob([bytes.slice(0, -1)])))
  const start = new DataView(bytes.buffer).getUint32(bytes.length - 6, true)
  const duplicate = bytes.slice()
  duplicate[start + 47 + 46] = 120
  await assert.rejects(indexZip(new Blob([duplicate])))
  bytes[start + 42] = 1
  await assert.rejects(indexZip(new Blob([bytes])))
})

it('opens both legacy STORE formats with an optional host', async () => {
  for (const records of [true, false]) {
    const { body } = await gzipUserBackup({ ...doc, version: records ? 4 : 3 })
    const bytes = await buildBackupZip({ apps: [], hostGz: body, records })
    const zip = await openBinaryBackup(new Blob([new Uint8Array(bytes)]))
    assert.equal(zip.manifest.version, records ? 2 : 1)
    assert.equal((await zip.select(new Set(['host.gz']))).apps.length, 0)
  }
})

it('reads unindexed attachments on demand and skips obsolete blobs on replacement', async () => {
  const disk = new MemoryVfs()
  const tree = new DurableTree(disk)
  await tree.putApp(app)
  const enc = new TextEncoder()
  await disk.writeBytes('apps/test/db/meta.json', enc.encode('{"schemaVersion":1}'))
  for (const id of ['abcdefgh', 'ijklmnop']) {
    await disk.writeBytes('apps/test/blobs/' + id, Uint8Array.of(7))
    await disk.writeBytes('apps/test/blobs/' + id + '.meta.json', enc.encode('{"mime":"image/png"}'))
  }
  const read = disk.readBytes.bind(disk)
  const calls: string[] = []
  disk.readBytes = async path => {
    if (/blobs\/[a-z]+$/.test(path)) calls.push('read')
    return read(path)
  }
  await tree.exportAppDbBackup('test', files, async () => { calls.push('emit') })
  assert.deepEqual(calls, ['read', 'emit', 'read', 'emit'])
  calls.length = 0
  await tree.importAppDbBackup('test', { schemaVersion: 1, collections: { notes: [] } })
  assert.deepEqual(calls, [])
  assert.equal((await tree.exportAppDbBackup('test', files))?.blobs, undefined)
})

it('checks the manifest CRC even if the edited name still parses', async t => {
  const { bytes } = await archive(t)
  const index = bytes.indexOf('"name":"Notes"')
  assert.ok(index >= 0)
  bytes[index + 8] = 84
  await assert.rejects(openBinaryBackup(new Blob([bytes])), /备份文件不完整/)
})

it('cancels the archive instead of replaying output after a concurrent removal', async t => {
  const { calls } = installSink(t)
  const tree = new DurableTree(new MemoryVfs())
  const other = new DurableTree(tree.vfs)
  const caps = { read: true, write: true, blob: true }
  const blob = await tree.runAppObjectStore(app.id, files, 'putBlob',
    { mime: 'image/png', bytesRef: 'AQID' }, caps) as { blobId: string }
  let count = 0
  await assert.rejects(saveBinaryBackup('test.zip', async emit => {
    await tree.exportAppDbBackup(app.id, files, async (key, bytes) => {
      count++
      await emit(0, key, bytes)
      await other.runAppObjectStore(app.id, files, 'deleteBlob', { id: blob.blobId }, caps)
    })
    return doc
  }), { code: 'record_conflict' })
  assert.equal(count, 1)
  assert.equal(calls.at(-1), 'cancel')
  assert.equal((await tree.exportAppDbBackup(app.id, files))?.blobs, undefined)
})
