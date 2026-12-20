import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  APP_DB_MIGRATIONS_GLOBAL,
  DB_META_REL,
  DB_MIGRATIONS_DIR,
  DB_SCHEMA_FILE,
  STORE_CAPABILITIES,
  STORE_CONNECTION_ID,
  STORE_ERROR_CODES,
  STORE_METHODS,
  assertStoreFieldValue,
  storeFieldLooksLikeFilePayload,
  storeIsDefaultSessionBridge,
} from './storeContract.ts'

describe('light-app object store contract', () => {
  it('locks connection id and capability points', () => {
    assert.equal(STORE_CONNECTION_ID, 'sepzok-store')
    assert.deepEqual([...STORE_CAPABILITIES], [
      'store_read',
      'store_write',
      'store_blob',
    ])
  })

  it('locks CRUD + blob methods and excludes session open/close', () => {
    assert.deepEqual([...STORE_METHODS], [
      'search',
      'read',
      'create',
      'write',
      'unlink',
      'putBlob',
      'getBlob',
      'deleteBlob',
      'recordsV2',
    ])
    assert.ok(!STORE_METHODS.includes('open' as (typeof STORE_METHODS)[number]))
    assert.ok(!STORE_METHODS.includes('close' as (typeof STORE_METHODS)[number]))
  })

  it('keeps db schema paths separate from bag data-schema / migrations', () => {
    assert.equal(DB_SCHEMA_FILE, 'db-schema.json')
    assert.equal(DB_MIGRATIONS_DIR, 'db-migrations/')
    assert.equal(APP_DB_MIGRATIONS_GLOBAL, 'APP_DB_MIGRATIONS')
    assert.equal(DB_META_REL, 'db/meta.json')
    assert.notEqual(DB_SCHEMA_FILE, 'data-schema.json')
    assert.notEqual(DB_MIGRATIONS_DIR, 'migrations/')
  })

  it('is not the default session-data bridge', () => {
    assert.equal(storeIsDefaultSessionBridge(), false)
    assert.notEqual(STORE_CONNECTION_ID, 'sepzok-session')
  })

  it('rejects file data URLs in record fields', () => {
    assert.equal(
      storeFieldLooksLikeFilePayload('data:image/png;base64,iVBORw0KGgo='),
      true,
    )
    assert.equal(storeFieldLooksLikeFilePayload('plain note'), false)
    assert.equal(storeFieldLooksLikeFilePayload(42), false)
    assert.throws(
      () => assertStoreFieldValue('data:text/plain;base64,aGVsbG8td29ybGQ='),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_blob_in_field',
    )
  })

  it('lists stable error codes including capability and blob-in-field', () => {
    assert.ok(STORE_ERROR_CODES.includes('store_capability_denied'))
    assert.ok(STORE_ERROR_CODES.includes('store_blob_in_field'))
    assert.ok(STORE_ERROR_CODES.includes('store_migration_missing_down'))
    assert.ok(STORE_ERROR_CODES.includes('store_not_implemented'))
    assert.ok(STORE_ERROR_CODES.includes('store_unavailable'))
  })
})
