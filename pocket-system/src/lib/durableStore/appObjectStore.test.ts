import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DB_SCHEMA_FILE } from '../runtime/storeContract.ts'
import { MemoryVfs } from './memoryVfs.ts'
import {
  parseDbSchemaManifest,
  readDbMeta,
  requireDbSchema,
  runStoreMethod,
  storeError,
  writeDbMeta,
} from './appObjectStore.ts'

const SCHEMA = `{
  "version": 1,
  "collections": {
    "notes": {
      "fields": {
        "title": { "type": "string", "required": true },
        "body": { "type": "string" },
        "done": { "type": "boolean" },
        "cover": { "type": "blobRef" }
      }
    }
  }
}`

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const capsAll = { read: true, write: true, blob: true }
const capsRead = { read: true, write: false, blob: false }

describe('appObjectStore', () => {
  it('parses db-schema.json and rejects bag data-schema shape', () => {
    const schema = parseDbSchemaManifest(SCHEMA)
    assert.ok(schema)
    assert.equal(schema.version, 1)
    assert.ok(schema.collections.notes)
    assert.equal(parseDbSchemaManifest('{"version":2}'), null)
  })

  it('requires db-schema.json from workspace files', () => {
    assert.throws(
      () => requireDbSchema({ 'data-schema.json': '{"version":2}' }),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_schema_mismatch',
    )
    const schema = requireDbSchema({ [DB_SCHEMA_FILE]: SCHEMA })
    assert.equal(schema.version, 1)
  })

  it('create persists db/meta.json and refuses to stamp a newer schema version', async () => {
    const vfs = new MemoryVfs()
    const schema = requireDbSchema({ [DB_SCHEMA_FILE]: SCHEMA })
    await runStoreMethod(
      vfs,
      'meta-app',
      schema,
      'create',
      { collection: 'notes', values: { title: 'persist' } },
      capsAll,
    )
    const meta = await readDbMeta(vfs, 'meta-app')
    assert.equal(meta.schemaVersion, 1)

    await writeDbMeta(vfs, 'meta-app', { schemaVersion: 1 })
    const schemaV2 = requireDbSchema({
      [DB_SCHEMA_FILE]: SCHEMA.replace('"version": 1', '"version": 2'),
    })
    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'meta-app',
          schemaV2,
          'create',
          { collection: 'notes', values: { title: 'skip-migrate' } },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_schema_mismatch',
    )
    assert.equal((await readDbMeta(vfs, 'meta-app')).schemaVersion, 1)
  })

  it('creates, searches, reads, writes, unlinks records on durable vfs', async () => {
    const vfs = new MemoryVfs()
    const files = { [DB_SCHEMA_FILE]: SCHEMA }
    const schema = requireDbSchema(files)

    const created = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'create',
      { collection: 'notes', values: { title: 'A', body: 'one' } },
      capsAll,
    )) as { record: { id: string; title: string } }
    assert.equal(created.record.title, 'A')
    assert.ok(created.record.id)

    await runStoreMethod(
      vfs,
      'app1',
      schema,
      'create',
      { collection: 'notes', values: { title: 'B', done: true } },
      capsAll,
    )

    const listed = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'search',
      { collection: 'notes', domain: { done: true } },
      capsAll,
    )) as { records: unknown[]; total: number }
    assert.equal(listed.total, 1)

    const read = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'read',
      { collection: 'notes', id: created.record.id },
      capsAll,
    )) as { record: { body: string } }
    assert.equal(read.record.body, 'one')

    const written = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'write',
      { collection: 'notes', id: created.record.id, values: { body: 'two' } },
      capsAll,
    )) as { record: { body: string } }
    assert.equal(written.record.body, 'two')

    const unlinked = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'unlink',
      { collection: 'notes', ids: [created.record.id] },
      capsAll,
    )) as { removed: number }
    assert.equal(unlinked.removed, 1)

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'read',
          { collection: 'notes', id: created.record.id },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_record_missing',
    )
  })

  it('denies write without store_write and rejects file payloads / unknown fields', async () => {
    const vfs = new MemoryVfs()
    const schema = requireDbSchema({ [DB_SCHEMA_FILE]: SCHEMA })

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'create',
          { collection: 'notes', values: { title: 'x' } },
          capsRead,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_capability_denied',
    )

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'create',
          {
            collection: 'notes',
            values: {
              title: 'x',
              body: 'data:image/png;base64,iVBORw0KGgo=',
            },
          },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_blob_in_field',
    )

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'create',
          { collection: 'notes', values: { title: 'x', extra: 1 } },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_schema_mismatch',
    )

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'search',
          { collection: 'missing' },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_unknown_collection',
    )
  })

  it('putBlob/getBlob/deleteBlob with reference refusal', async () => {
    const vfs = new MemoryVfs()
    const schema = requireDbSchema({ [DB_SCHEMA_FILE]: SCHEMA })

    const put = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'putBlob',
      { mime: 'image/png', dataUrl: TINY_PNG },
      capsAll,
    )) as { blobId: string }
    assert.ok(put.blobId)

    const got = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'getBlob',
      { id: put.blobId },
      capsAll,
    )) as { dataUrl: string; mime: string }
    assert.match(got.dataUrl, /^data:image\/png;base64,/)
    assert.equal(got.mime, 'image/png')

    await runStoreMethod(
      vfs,
      'app1',
      schema,
      'create',
      {
        collection: 'notes',
        values: { title: 'pic', cover: put.blobId },
      },
      capsAll,
    )

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'deleteBlob',
          { id: put.blobId },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_schema_mismatch',
    )

    const listed = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'search',
      { collection: 'notes' },
      capsAll,
    )) as { records: { id: string }[] }

    await runStoreMethod(
      vfs,
      'app1',
      schema,
      'unlink',
      { collection: 'notes', ids: listed.records.map((r) => r.id) },
      capsAll,
    )

    await runStoreMethod(
      vfs,
      'app1',
      schema,
      'deleteBlob',
      { id: put.blobId },
      capsAll,
    )

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'getBlob',
          { id: put.blobId },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_blob_missing',
    )
    assert.equal(storeError('store_unavailable').code, 'store_unavailable')
  })

  it('putBlob accepts bytesRef string and object forms', async () => {
    const vfs = new MemoryVfs()
    const schema = requireDbSchema({ [DB_SCHEMA_FILE]: SCHEMA })
    const b64 = TINY_PNG.split(',')[1]!

    const asString = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'putBlob',
      { mime: 'image/png', bytesRef: b64 },
      capsAll,
    )) as { blobId: string }
    assert.ok(asString.blobId)

    const got1 = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'getBlob',
      { id: asString.blobId },
      capsAll,
    )) as { mime: string; dataUrl: string }
    assert.equal(got1.mime, 'image/png')
    assert.match(got1.dataUrl, /^data:image\/png;base64,/)

    const asObj = (await runStoreMethod(
      vfs,
      'app1',
      schema,
      'putBlob',
      { bytesRef: { base64: b64, mime: 'image/png' } },
      capsAll,
    )) as { blobId: string }
    assert.ok(asObj.blobId)

    await assert.rejects(
      () =>
        runStoreMethod(
          vfs,
          'app1',
          schema,
          'putBlob',
          { bytesRef: { mime: 'image/png' } },
          capsAll,
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_schema_mismatch',
    )
  })
})
