import {
  readAppSource,
  readRunnerFrameSource,
} from '../../../scripts/lib/read-app-source.mjs'
import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { installDurableTestVfs, requireTree } from '../durableStore/runtime.ts'
import { RECORDS_V2_SCHEMA } from '../durableStore/starterRecords.ts'
import { handleStoreBridgeRequest } from '../runtime/storeBridgeHost.ts'
import {
  PREVIEW_STORAGE_SUFFIX,
  destroyPreviewStorage,
  isPreviewStorageAppId,
  previewStorageAppId,
} from './previewStorage.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('previewStorageAppId', () => {
  it('adds a stable suffix and is idempotent', () => {
    assert.equal(previewStorageAppId('app-1'), `app-1${PREVIEW_STORAGE_SUFFIX}`)
    assert.equal(
      previewStorageAppId(`app-1${PREVIEW_STORAGE_SUFFIX}`),
      `app-1${PREVIEW_STORAGE_SUFFIX}`,
    )
    assert.equal(previewStorageAppId(''), '')
    assert.equal(isPreviewStorageAppId('app-1'), false)
    assert.equal(isPreviewStorageAppId(`app-1${PREVIEW_STORAGE_SUFFIX}`), true)
    assert.equal(isPreviewStorageAppId(PREVIEW_STORAGE_SUFFIX), false)
  })

  it('does not collide with official id lookup keys', () => {
    const official = readFileSync(join(here, '../officialAppIds.ts'), 'utf8')
    assert.doesNotMatch(official, /::preview/)
    assert.doesNotMatch(previewStorageAppId('sepzok-ledger'), /^sepzok-ledger$/)
  })
})

describe('Studio trial records', () => {
  afterEach(() => installDurableTestVfs(null))

  const call = (appId: string, op: string, args: Record<string, unknown> = {}) =>
    handleStoreBridgeRequest({
      source: 'sepzok-store', type: 'request', id: 1, method: 'recordsV2',
      params: { op, table: 'records', ...args },
    }, {
      appId, files: { 'db-schema.json': RECORDS_V2_SCHEMA },
      caps: { read: true, write: true, blob: true },
    })
  const add = (appId: string, title: string) => call(appId, 'add', {
    values: { title, attachments: [new File([title], 'note.txt')] },
  })

  it('orders trial migration before leave and skips migration after cancellation', async () => {
    const disk = new MemoryVfs()
    installDurableTestVfs(disk)
    const tree = await requireTree()
    const preview = previewStorageAppId('notes')
    const files = { 'db-schema.json': RECORDS_V2_SCHEMA }
    const db = 'apps/' + preview + '/db'
    await Promise.all([tree.migrateAppDb(preview, files), tree.clearPreviewObjectStore(preview)])
    assert.equal(await disk.exists(db), false)
    const { migrateLiveAppDb } = await import('../appDbHost.ts')
    await migrateLiveAppDb(preview, files, () => true)
    assert.equal(await disk.exists(db), false)
    const changed = JSON.parse(RECORDS_V2_SCHEMA)
    changed.collections.records.fields.note = { type: 'string' }
    await tree.migrateAppDb(preview, { 'db-schema.json': JSON.stringify(changed) })
    assert.ok(await disk.exists(db + '/meta.json'))
  })

  it('retains records across refresh, drops pending trial writes on leave and preserves real files', async () => {
    const disk = new MemoryVfs()
    installDurableTestVfs(disk)
    const tree = await requireTree()
    const appId = 'notes'
    const preview = previewStorageAppId(appId)
    const real = await add(appId, 'saved') as { id: string; attachments: { id: string }[] }
    await add(preview, 'trial')
    await disk.writeBytes('apps/' + preview + '/blobs/legacy', new Uint8Array([1]))
    await disk.writeBytes('apps/notes/blobs/legacy', new Uint8Array([2]))
    await tree.applyAppStorageMutation(preview, { method: 'clear' })
    const refreshed = previewStorageAppId(appId)
    assert.equal(await call(refreshed, 'count'), 1)
    assert.equal((await call(refreshed, 'fileList') as unknown[]).length, 1)

    const writing = add(preview, 'last write')
    const leaving = destroyPreviewStorage(appId)
    const reopened = call(previewStorageAppId(appId), 'count')
    await Promise.all([writing, leaving])
    assert.equal(await reopened, 0)
    assert.deepEqual(await call(preview, 'fileList'), [])
    assert.equal(await disk.exists('apps/' + preview + '/db'), false)
    assert.equal(await disk.exists('apps/' + preview + '/blobs'), false)
    assert.deepEqual(await call(appId, 'get', { id: real.id }), real)
    const file = await call(appId, 'fileRead', { id: real.attachments[0]!.id }) as Blob
    assert.equal(await file.text(), 'saved')
    assert.deepEqual(await disk.readBytes('apps/notes/blobs/legacy'), new Uint8Array([2]))
  })

  it('reports a failed db removal without leaking IDs or stopping other cleanup', async t => {
    const disk = new MemoryVfs()
    installDurableTestVfs(disk)
    const tree = await requireTree()
    const preview = previewStorageAppId('private-notes')
    await add(preview, 'trial')
    await disk.writeBytes('apps/' + preview + '/blobs/legacy', new Uint8Array([1]))
    const reminder = { id: 'trial', appId: preview, fireAt: 1, createdAt: 1,
      title: 'trial', body: '', tag: '', vibrate: false }
    await tree.putReminder(reminder)
    await tree.putReminder({ ...reminder, id: 'real', appId: 'private-notes' })
    const remove = disk.rmrf.bind(disk)
    disk.rmrf = async path => {
      if (path === 'apps/' + preview + '/db') throw Error(path)
      await remove(path)
    }
    const warning = t.mock.method(console, 'warn', () => {})
    await destroyPreviewStorage('private-notes')
    assert.deepEqual(warning.mock.calls.map(c => c.arguments), [['Studio preview cleanup failed for db']])
    assert.equal(await disk.exists('apps/' + preview + '/blobs'), false)
    assert.deepEqual((await tree.listReminders()).map(row => row.id), ['real'])
    disk.rmrf = remove
    await destroyPreviewStorage('private-notes')
    assert.equal(await call(preview, 'count'), 0)
  })

  it('refuses real IDs, unsafe path segments and namespaces with real app metadata', async () => {
    const disk = new MemoryVfs()
    installDurableTestVfs(disk)
    const tree = await requireTree()
    const occupied = previewStorageAppId('notes')
    await add('notes', 'saved')
    await add(occupied, 'existing')
    await disk.writeBytes('apps/' + occupied + '/meta.json', new TextEncoder().encode('{}'))
    for (const id of ['notes', '::preview', '..::preview', 'notes/db/bad::preview',
      'notes\\bad::preview', 'notes::preview::preview', occupied]) {
      assert.equal(await tree.clearPreviewObjectStore(id), 'protected', id)
    }
    await destroyPreviewStorage('notes')
    assert.equal(await call('notes', 'count'), 1)
    assert.equal(await call(occupied, 'count'), 1)
  })
})

describe('destroyPreviewStorage wiring', () => {
  it('clears only the preview id and never the real app id', () => {
    const src = readFileSync(join(here, 'previewStorage.ts'), 'utf8')
    assert.match(src, /clearAppStorage\(previewId\)/)
    assert.match(src, /cancelAllRemindersForApp\(previewId\)/)
    assert.match(src, /cancelAllAlertsForApp\(previewId\)/)
    assert.match(src, /releaseLightAppKeepAlive\(previewId\)/)
    assert.doesNotMatch(src, /clearAppStorage\(appId\)/)
    assert.doesNotMatch(src, /cancelAllRemindersForApp\(appId\)/)
    assert.doesNotMatch(src, /cancelAllAlertsForApp\(appId\)/)
  })

  it('leave and Studio app switch call destroy, not PreviewFrame unmount', () => {
    const leave = readFileSync(join(here, 'leave.ts'), 'utf8')
    const view = readStudioViewSource()
    const frame = readFileSync(join(here, '../../components/PreviewFrame.tsx'), 'utf8')
    const runner = readRunnerFrameSource()
    const app = readAppSource()
    assert.match(leave, /destroyPreviewStorage\(opts\.appId\)/)
    assert.match(view, /destroyPreviewStorage\(prevId\)/)
    assert.doesNotMatch(frame, /destroyPreviewStorage/)
    assert.match(runner, /storageAppId/)
    assert.match(runner, /persistAppId/)
    assert.match(runner, /handlePreviewListPreviewBridgeRequest/)
    assert.match(frame, /previewStorageAppId\(appId\)/)
    assert.match(frame, /lightAppBridgeSource/)
    assert.match(view, /lightAppBridgeSource=\{/)
    // ac45825d3 removed the trial-to-real reminder, so enteringRealRun no longer exists.
    assert.doesNotMatch(app, /enteringRealRun/)
    assert.doesNotMatch(app, /leavingPreviewToUse/)
  })
})
