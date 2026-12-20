/**
 * Light-app object store contract constants.
 * Docs: docs/LIGHT_APP_OBJECT_STORE.md
 * Inject window.sepzok.store only when the app opts in (declared capability).
 */

export const STORE_CONNECTION_ID = 'sepzok-store' as const

export const STORE_CAPABILITIES = [
  'store_read',
  'store_write',
  'store_blob',
] as const

export type StoreCapability = (typeof STORE_CAPABILITIES)[number]

/** Injected API surface when the runtime ships. */
export const STORE_METHODS = [
  'search',
  'read',
  'create',
  'write',
  'unlink',
  'putBlob',
  'getBlob',
  'deleteBlob',
  'recordsV2',
] as const

export type StoreMethod = (typeof STORE_METHODS)[number]

/** Workspace manifest (separate from bag data-schema.json). */
export const DB_SCHEMA_FILE = 'db-schema.json'

/** Migration scripts directory (separate from migrations/). */
export const DB_MIGRATIONS_DIR = 'db-migrations/'

/** Registry global name inside db-migrations/<n>.js */
export const APP_DB_MIGRATIONS_GLOBAL = 'APP_DB_MIGRATIONS'

/** Live schema version file under apps/{appId}/db/ */
export const DB_META_REL = 'db/meta.json'

export const STORE_ERROR_CODES = [
  'store_corrupt',
  'record_conflict',
  'store_not_implemented',
  'store_unavailable',
  'store_capability_denied',
  'store_unknown_collection',
  'store_schema_mismatch',
  'store_record_missing',
  'store_blob_missing',
  'store_blob_in_field',
  'store_migration_missing_down',
  'store_limit',
] as const

export type StoreErrorCode = (typeof STORE_ERROR_CODES)[number]

const FILE_DATA_URL = /data:[^;,\s]{1,120};base64,[A-Za-z0-9+/]{8,}/i

/** Record field values must not embed file data URLs (use putBlob + blobRef). */
export function storeFieldLooksLikeFilePayload(value: unknown): boolean {
  if (typeof value !== 'string') return false
  return FILE_DATA_URL.test(value)
}

export function assertStoreFieldValue(value: unknown): void {
  if (!storeFieldLooksLikeFilePayload(value)) return
  const err = new Error('store_blob_in_field')
  ;(err as Error & { code?: string }).code = 'store_blob_in_field'
  throw err
}

/** Object store is not session-data; keep the default path distinct. */
export function storeIsDefaultSessionBridge(): boolean {
  return false
}
