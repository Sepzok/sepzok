/**
 * Per-app object store (sepzok.store) — schema parse, CRUD, durable paths.
 * Docs: docs/LIGHT_APP_OBJECT_STORE.md
 */
import { entriesOf, pages } from './recordPages.ts'
import { normalizeDomain, matches, page, validateScalar, checkRevision } from '../../../packages/record-contract/index.js'
import { sha256HexText } from '../bytes.ts'
import {
  DB_META_REL,
  DB_SCHEMA_FILE,
  STORE_ERROR_CODES,
  assertStoreFieldValue,
  type StoreErrorCode,
  type StoreMethod,
} from '../runtime/storeContract.ts'
import { assertSafeRelPath, joinRel } from './paths.ts'
import {
  ensureDir,
  readText,
  writeBytesAtomic,
  writeJsonAtomic,
  type Vfs,
} from './vfs.ts'

export const DB_FIELD_TYPES = [
  'string',
  'number',
  'boolean',
  'json',
  'blobRef',
] as const

export type DbFieldType = (typeof DB_FIELD_TYPES)[number]

export type DbFieldDef = {
  type: DbFieldType
  required?: boolean
  default?: unknown
}

export type DbCollectionDef = {
  fields: Record<string, DbFieldDef>
  /** When true, create() may honor values.id as a stable id. */
  allowClientId?: boolean
}

export type DbSchema = {
  version: number
  collections: Record<string, DbCollectionDef>
}

export type StoreRecord = {
  id: string
  [key: string]: unknown
}

export type DbMeta = {
  schemaVersion: number
}

const COLLECTION_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/
const BLOB_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/
const DEFAULT_SEARCH_LIMIT = 100
const MAX_SEARCH_LIMIT = 500
export const STORE_BLOB_MAX_BYTES = 16 * 1024 * 1024

const DATA_URL_B64 =
  /^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/i

export function storeError(
  code: StoreErrorCode,
  message?: string,
): Error & { code: StoreErrorCode } {
  const err = new Error(message || code) as Error & { code: StoreErrorCode }
  err.code = code
  return err
}

export function isStoreErrorCode(value: unknown): value is StoreErrorCode {
  return (
    typeof value === 'string' &&
    (STORE_ERROR_CODES as readonly string[]).includes(value)
  )
}

function isDbFieldType(value: unknown): value is DbFieldType {
  return (
    typeof value === 'string' &&
    (DB_FIELD_TYPES as readonly string[]).includes(value)
  )
}

export function parseDbSchemaManifest(raw: string | undefined): DbSchema | null {
  if (!raw || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw) as {
      version?: unknown
      collections?: unknown
    }
    const version = Number(parsed?.version)
    if (!Number.isInteger(version) || version < 1) return null
    if (!parsed.collections || typeof parsed.collections !== 'object') return null
    const collections: Record<string, DbCollectionDef> = {}
    for (const [name, def] of Object.entries(
      parsed.collections as Record<string, unknown>,
    )) {
      if (!COLLECTION_NAME_RE.test(name) || name in Object.prototype) return null
      if (!def || typeof def !== 'object') return null
      const fieldsRaw = (def as { fields?: unknown }).fields
      if (!fieldsRaw || typeof fieldsRaw !== 'object') return null
      const fields: Record<string, DbFieldDef> = {}
      for (const [fieldName, fieldDef] of Object.entries(
        fieldsRaw as Record<string, unknown>,
      )) {
        if (!fieldName || fieldName === 'id' || fieldName === '__revision' || fieldName in Object.prototype) return null
        if (!fieldDef || typeof fieldDef !== 'object') return null
        const type = (fieldDef as { type?: unknown }).type
        if (!isDbFieldType(type)) return null
        const required = Boolean((fieldDef as { required?: unknown }).required)
        fields[fieldName] = required ? { type, required: true } : { type }
        if ('default' in fieldDef) {
          validateField(type,fieldDef.default,required,fieldName)
          fields[fieldName].default = fieldDef.default
        }
      }
      const allowClientId = Boolean(
        (def as { allowClientId?: unknown }).allowClientId,
      )
      collections[name] = allowClientId
        ? { fields, allowClientId: true }
        : { fields }
    }
    return { version, collections }
  } catch {
    return null
  }
}

export function requireDbSchema(files: Record<string, string>): DbSchema {
  const schema = parseDbSchemaManifest(files[DB_SCHEMA_FILE])
  if (!schema) {
    throw storeError(
      'store_schema_mismatch',
      '需要工作区 db-schema.json',
    )
  }
  return schema
}

function requireCollection(
  schema: DbSchema,
  collection: unknown,
): { name: string; def: DbCollectionDef } {
  const name = typeof collection === 'string' ? collection.trim() : ''
  if (!name || !COLLECTION_NAME_RE.test(name)) {
    throw storeError('store_unknown_collection', '集合名无效')
  }
  const def = schema.collections[name]
  if (!Object.prototype.hasOwnProperty.call(schema.collections, name)) {
    throw storeError('store_unknown_collection', `未知集合 ${name}`)
  }
  return { name, def }
}

function assertFieldType(type: DbFieldType, value: unknown): void {
  if (value == null) return
  switch (type) {
    case 'string':
    case 'blobRef':
      if (typeof value !== 'string') {
        throw storeError('store_schema_mismatch', '字段类型须为 string')
      }
      assertStoreFieldValue(value)
      return
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw storeError('store_schema_mismatch', '字段类型须为 number')
      }
      return
    case 'boolean':
      if (typeof value !== 'boolean') {
        throw storeError('store_schema_mismatch', '字段类型须为 boolean')
      }
      return
    case 'json':
      JSON.stringify(value, (_key, item) => {
        assertStoreFieldValue(item)
        if (typeof item === 'undefined' || (typeof item === 'number' && !Number.isFinite(item)))
          throw storeError('store_schema_mismatch', '字段值无效')
        return item
      })
      return
    default:
      throw storeError('store_schema_mismatch', '未知字段类型')
  }
}

function validateField(type:Parameters<typeof assertFieldType>[0],value:unknown,required:boolean,name:string){
  assertFieldType(type,value)
  if(type!=='json') validateScalar(type,value,required,name)
  else if(value==null && required) throw storeError('store_schema_mismatch','请填写 '+name)
}

export function sanitizeValues(
  def: DbCollectionDef,
  values: unknown,
  opts: { partial: boolean },
): Record<string, unknown> {
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw storeError('store_schema_mismatch', 'values 须为对象')
  }
  const raw = values as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(raw)) {
    if (key === 'id') continue
    if (!Object.prototype.hasOwnProperty.call(def.fields, key)) {
      throw storeError('store_schema_mismatch', `未知字段 ${key}`)
    }
  }
  for (const [fieldName, fieldDef] of Object.entries(def.fields)) {
    if (!Object.prototype.hasOwnProperty.call(raw, fieldName)) {
      if (!opts.partial && 'default' in fieldDef) {
        validateField(fieldDef.type,fieldDef.default,!!fieldDef.required,fieldName)
        out[fieldName] = fieldDef.default
        continue
      }
      if (!opts.partial && fieldDef.required) {
        throw storeError('store_schema_mismatch', `缺少字段 ${fieldName}`)
      }
      continue
    }
    const value = raw[fieldName]
    if (value == null && fieldDef.required && !opts.partial) {
      throw storeError('store_schema_mismatch', `缺少字段 ${fieldName}`)
    }
    validateField(fieldDef.type,value,!!fieldDef.required,fieldName)
    out[fieldName] = value
  }
  return out
}

function newRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function publicRow(row: StoreRecord) {
  const { __revision, ...record } = row
  return record
}
async function revision(row: StoreRecord) {
  return typeof row.__revision === 'string' ? row.__revision : sha256HexText(JSON.stringify(row))
}

async function checkRefs(vfs: Vfs, appId: string, def: DbCollectionDef, row: StoreRecord) {
  for (const [field, rule] of Object.entries(def.fields)) {
    if (rule.type !== 'blobRef' || row[field] == null) continue
    const id = String(row[field])
    if (!BLOB_ID_RE.test(id) || !(await vfs.exists(joinRel('apps', appId, blobBytesRel(id)))))
      throw storeError('store_blob_missing', '附件不存在')
  }
}

export function collectionRel(collection: string): string {
  const safe = assertSafeRelPath(`${collection}.json`)
  return joinRel('db', 'collections', safe)
}

function blobBytesRel(blobId: string): string {
  return joinRel('blobs', assertSafeRelPath(blobId))
}

function blobMetaRel(blobId: string): string {
  return joinRel('blobs', assertSafeRelPath(`${blobId}.meta.json`))
}

function decodeBytesRef(
  raw: unknown,
  mimeHint: string,
): { mime: string; bytes: Uint8Array } {
  let mime = mimeHint || 'application/octet-stream'
  let b64 = ''
  if (typeof raw === 'string') {
    b64 = raw.trim()
  } else if (raw && typeof raw === 'object') {
    const o = raw as { base64?: unknown; dataBase64?: unknown; mime?: unknown }
    if (typeof o.mime === 'string' && o.mime.trim()) mime = o.mime.trim()
    if (typeof o.base64 === 'string') b64 = o.base64.trim()
    else if (typeof o.dataBase64 === 'string') b64 = o.dataBase64.trim()
  }
  if (!b64) {
    throw storeError('store_schema_mismatch', 'bytesRef 须含 base64')
  }
  // Allow accidental data URL in bytesRef.base64
  if (b64.startsWith('data:')) {
    return decodeDataUrl(b64)
  }
  try {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    if (!out.length) throw storeError('store_schema_mismatch', '附件内容为空')
    return { mime, bytes: out }
  } catch (err) {
    if (err && typeof err === 'object' && (err as { code?: string }).code) throw err
    throw storeError('store_schema_mismatch', 'bytesRef base64 无效')
  }
}

function decodeDataUrl(dataUrl: string): { mime: string; bytes: Uint8Array } {
  const m = DATA_URL_B64.exec(dataUrl.trim())
  if (!m) {
    throw storeError('store_schema_mismatch', '需要 dataUrl;base64,…')
  }
  const mime = (m[1] || 'application/octet-stream').trim()
  const b64 = m[2]!.replace(/\s+/g, '')
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return { mime, bytes }
}

function encodeDataUrl(mime: string, bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  const b64 = btoa(binary)
  const type = mime.trim() || 'application/octet-stream'
  return `data:${type};base64,${b64}`
}

async function blobReferenced(
  vfs: Vfs,
  appId: string,
  schema: DbSchema,
  blobId: string,
): Promise<boolean> {
  for (const [collectionName, def] of Object.entries(schema.collections)) {
    const blobFields = Object.entries(def.fields).filter(
      ([, field]) => field.type === 'blobRef',
    )
    if (!blobFields.length) continue
    const rows = await readCollectionRows(vfs, appId, collectionName)
    for (const row of rows) {
      for (const [fieldName] of blobFields) {
        if (row[fieldName] === blobId) return true
      }
    }
  }
  return false
}

async function readJson<T>(vfs: Vfs, path: string): Promise<T | null> {
  const raw = await readText(vfs, path)
  if (raw === null) return null
  try {
    const data = JSON.parse(raw)
    if (data === null) throw Error()
    return data
  } catch {
    throw storeError('store_corrupt', '无法读取已保存的数据')
  }
}

export async function readDbMeta(vfs: Vfs, appId: string): Promise<DbMeta> {
  const text = await readText(vfs,joinRel('apps',appId,DB_META_REL))
  if (text===null) return {schemaVersion:1}
  let hit:DbMeta
  try { hit=JSON.parse(text) } catch { throw storeError('store_corrupt','数据版本无效') }
  if (
    hit &&
    typeof hit === 'object' &&
    Number.isInteger(hit.schemaVersion) &&
    hit.schemaVersion >= 1
  ) {
    return { schemaVersion: hit.schemaVersion }
  }
  throw storeError('store_corrupt', '数据版本无效')
}

export async function writeDbMeta(
  vfs: Vfs,
  appId: string,
  meta: DbMeta,
): Promise<void> {
  await ensureDir(vfs, joinRel('apps', appId, 'db'))
  await writeJsonAtomic(vfs, joinRel('apps', appId, DB_META_REL), {
    schemaVersion: meta.schemaVersion,
  })
}

export async function readCollectionRows(
  vfs: Vfs,
  appId: string,
  collection: string,
): Promise<StoreRecord[]> {
  const path = joinRel('apps', appId, collectionRel(collection))
  const hit = await readJson<unknown>(vfs, path)
  if (hit === null) return []
  if (!Array.isArray(hit) && (collection === 'records' || collection === 'sz_tables')) {
    const index = pages(vfs, appId, collection)
    const rows = []
    for (const entry of entriesOf(hit)) rows.push(await index.read(entry))
    return rows
  }
  if (!Array.isArray(hit)) throw storeError('store_corrupt', '记录格式无效')
  const out: StoreRecord[] = []
  const seen = new Set<string>()
  for (const row of hit) {
    if (typeof row?.id !== 'string' || !row.id.trim() || seen.has(row.id)) throw storeError('store_corrupt','记录编号无效')
    seen.add(row.id)
    out.push(row)
  }
  return out
}

export async function writeCollectionRows(
  vfs: Vfs,
  appId: string,
  collection: string,
  rows: StoreRecord[],
): Promise<void> {
  await ensureDir(vfs, joinRel('apps', appId, 'db', 'collections'))
  await writeJsonAtomic(
    vfs,
    joinRel('apps', appId, collectionRel(collection)),
    rows,
  )
}

export type StoreCaps = {
  read: boolean
  write: boolean
  blob: boolean
}

function requireCap(caps: StoreCaps, need: 'read' | 'write' | 'blob'): void {
  if (need === 'read' && !caps.read) {
    throw storeError('store_capability_denied', '需要 store_read')
  }
  if (need === 'write' && !caps.write) {
    throw storeError('store_capability_denied', '需要 store_write')
  }
  if (need === 'blob' && !caps.blob) {
    throw storeError('store_capability_denied', '需要 store_blob')
  }
}

function parseLimit(raw: unknown): number {
  if (raw == null) return DEFAULT_SEARCH_LIMIT
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1) {
    throw storeError('store_limit', 'limit 无效')
  }
  return Math.min(n, MAX_SEARCH_LIMIT)
}

function parseOffset(raw: unknown): number {
  if (raw == null) return 0
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 0) {
    throw storeError('store_limit', 'offset 无效')
  }
  return n
}

export async function runStoreMethod(
  vfs: Vfs,
  appId: string,
  schema: DbSchema,
  method: StoreMethod,
  params: Record<string, unknown> | undefined,
  caps: StoreCaps,
): Promise<unknown> {
  const p = params || {}
  const modern = p.model !== undefined
  if (modern && p.collection !== undefined && p.model !== p.collection) throw storeError('store_schema_mismatch','集合名不一致')
  const collection = modern ? p.model : p.collection
  const exists = await vfs.exists(joinRel('apps',appId,DB_META_REL))
  if (exists && (await readDbMeta(vfs,appId)).schemaVersion !== schema.version) {
    throw storeError('store_schema_mismatch','数据格式已更改，请重新打开应用')
  }
  if (!exists && (method === 'create' || method === 'putBlob')) await writeDbMeta(vfs,appId,{schemaVersion:schema.version})

  if (method === 'putBlob') {
    requireCap(caps, 'blob')
    const mimeHint = typeof p.mime === 'string' ? p.mime.trim() : ''
    let mime = mimeHint || 'application/octet-stream'
    let bytes: Uint8Array
    if (p.bytesRef != null) {
      const decoded = decodeBytesRef(p.bytesRef, mimeHint)
      mime = decoded.mime
      bytes = decoded.bytes
    } else {
      const dataUrl = typeof p.dataUrl === 'string' ? p.dataUrl : ''
      if (!dataUrl) {
        throw storeError('store_schema_mismatch', '需要 dataUrl 或 bytesRef')
      }
      const parsed = decodeDataUrl(dataUrl)
      mime = mimeHint || parsed.mime
      bytes = parsed.bytes
    }
    const resolvedMime = mime
    if (bytes.byteLength > STORE_BLOB_MAX_BYTES) {
      throw storeError('store_limit', '附件过大')
    }
    const blobId = newRecordId()
    await ensureDir(vfs, joinRel('apps', appId, 'blobs'))
    await writeBytesAtomic(
      vfs,
      joinRel('apps', appId, blobBytesRel(blobId)),
      bytes,
    )
    await writeJsonAtomic(
      vfs,
      joinRel('apps', appId, blobMetaRel(blobId)),
      { mime: resolvedMime },
    )
    return { blobId }
  }

  if (method === 'getBlob') {
    requireCap(caps, 'blob')
    const id = typeof p.id === 'string' ? p.id.trim() : ''
    if (!id || !BLOB_ID_RE.test(id)) {
      throw storeError('store_blob_missing', '附件不存在')
    }
    const bytes = await vfs.readBytes(joinRel('apps', appId, blobBytesRel(id)))
    if (!bytes) {
      throw storeError('store_blob_missing', '附件不存在')
    }
    const meta = await readJson<{ mime?: string }>(
      vfs,
      joinRel('apps', appId, blobMetaRel(id)),
    )
    const mime =
      typeof meta?.mime === 'string' && meta.mime.trim()
        ? meta.mime.trim()
        : 'application/octet-stream'
    return { blobId: id, mime, dataUrl: encodeDataUrl(mime, bytes) }
  }

  if (method === 'deleteBlob') {
    requireCap(caps, 'blob')
    const id = typeof p.id === 'string' ? p.id.trim() : ''
    if (!id || !BLOB_ID_RE.test(id)) {
      throw storeError('store_blob_missing', '附件不存在')
    }
    const path = joinRel('apps', appId, blobBytesRel(id))
    if (!(await vfs.exists(path))) {
      throw storeError('store_blob_missing', '附件不存在')
    }
    if (await blobReferenced(vfs, appId, schema, id)) {
      throw storeError(
        'store_schema_mismatch',
        '仍有记录引用该附件，不能删除',
      )
    }
    await vfs.delete(path)
    const metaPath = joinRel('apps', appId, blobMetaRel(id))
    if (await vfs.exists(metaPath)) await vfs.delete(metaPath)
    return { deleted: true }
  }

  if (method === 'search') {
    requireCap(caps, 'read')
    const { name } = requireCollection(schema, collection)
    const domain = normalizeDomain(p.domain, schema.collections[name]!.fields)
    const {limit,offset} = modern ? page(p.limit,p.offset) : {limit:parseLimit(p.limit),offset:parseOffset(p.offset)}
    const rows = await readCollectionRows(vfs, appId, name)
    const filtered = rows.filter(row => matches(row, domain))
    // Sort the filtered copies, never the persisted rows. Keep legacy queries
    // and unknown sort formats in their original order.
    if (modern && Array.isArray(p.sort) && p.sort.length === 1) {
      const pair = p.sort[0]
      if (Array.isArray(pair) && pair.length === 2) {
        const [key, direction] = pair
        const fields = schema.collections[name]!.fields
        if (typeof key === 'string' && Object.prototype.hasOwnProperty.call(fields, key) &&
            ['number', 'string', 'boolean'].includes(fields[key]!.type) &&
            (direction === 'asc' || direction === 'desc')) {
          const order = direction === 'desc' ? -1 : 1
          filtered.sort((a, b) => {
            const left = a[key], right = b[key]
            if (left == null) return right == null ? 0 : 1
            if (right == null) return -1
            return left < right ? -order : left > right ? order : 0
          })
        }
      }
    }
    const selected = filtered.slice(offset,offset+limit)
    return {
      records:selected.map(publicRow), total:filtered.length,
      ...(modern ? { revisions:await Promise.all(selected.map(revision)) } : {}),
    }
  }

  if (method === 'read') {
    requireCap(caps, 'read')
    const { name } = requireCollection(schema, collection)
    const id = typeof p.id === 'string' ? p.id.trim() : ''
    if (!id) throw storeError('store_record_missing', '需要 id')
    const rows = await readCollectionRows(vfs, appId, name)
    const hit = rows.find((row) => row.id === id)
    if (!hit) throw storeError('store_record_missing', '记录不存在')
    return { record: publicRow(hit), ...(modern ? {revision:await revision(hit)} : {}) }
  }

  if (method === 'create') {
    requireCap(caps, 'write')
    const { name, def } = requireCollection(schema, collection)
    const values = sanitizeValues(def, p.values, { partial: false })
    let id = newRecordId()
    if (!modern && def.allowClientId) {
      const clientId =
        p.values &&
        typeof p.values === 'object' &&
        typeof (p.values as { id?: unknown }).id === 'string'
          ? String((p.values as { id: string }).id).trim()
          : ''
      if (clientId) id = clientId
    }
    const rows = await readCollectionRows(vfs, appId, name)
    if (rows.some((row) => row.id === id)) {
      throw storeError('store_schema_mismatch', '记录 id 已存在')
    }
    const record: StoreRecord = { id, ...values, __revision:newRecordId() }
    await checkRefs(vfs,appId,def,record)
    rows.push(record)
    await writeCollectionRows(vfs, appId, name, rows)
    return {record:publicRow(record), ...(modern ? {revision:record.__revision} : {})}
  }

  if (method === 'write') {
    requireCap(caps, 'write')
    const { name, def } = requireCollection(schema, collection)
    const id = typeof p.id === 'string' ? p.id.trim() : ''
    if (!id) throw storeError('store_record_missing', '需要 id')
    const patch = sanitizeValues(def, p.values, { partial: true })
    const rows = await readCollectionRows(vfs, appId, name)
    const idx = rows.findIndex((row) => row.id === id)
    if (idx < 0) throw storeError('store_record_missing', '记录不存在')
    if (modern || p.ifRevision !== undefined) checkRevision(await revision(rows[idx]!), p.ifRevision)
    const next: StoreRecord = { ...rows[idx]!, ...patch, id, __revision:newRecordId() }
    await checkRefs(vfs,appId,def,next)
    for (const [fieldName, fieldDef] of Object.entries(def.fields)) {
      if (fieldDef.required && next[fieldName] == null) {
        throw storeError('store_schema_mismatch', `缺少字段 ${fieldName}`)
      }
    }
    rows[idx] = next
    await writeCollectionRows(vfs, appId, name, rows)
    return {record:publicRow(next), ...(modern ? {revision:next.__revision} : {})}
  }

  if (method === 'unlink') {
    requireCap(caps, 'write')
    const { name } = requireCollection(schema, collection)
    const idsRaw = p.ids
    const ids = Array.isArray(idsRaw)
      ? idsRaw
          .map((id) => (typeof id === 'string' ? id.trim() : ''))
          .filter(Boolean)
      : typeof p.id === 'string' && p.id.trim()
        ? [p.id.trim()]
        : []
    if (!ids.length) throw storeError('store_record_missing', '需要 ids')
    const drop = new Set(ids)
    const rows = await readCollectionRows(vfs, appId, name)
    if (modern && (idsRaw !== undefined || ids.length !== 1)) throw storeError('store_schema_mismatch','一次只能删除一条记录')
    for (const id of drop) {
      const row = rows.find(r=>r.id===id)
      if (!row) throw storeError('store_record_missing','记录不存在')
      if (modern || p.ifRevision !== undefined) checkRevision(await revision(row),p.ifRevision)
    }
    const next = rows.filter((row) => !drop.has(row.id))
    await writeCollectionRows(vfs, appId, name, next)
    return { ok:true,removed: rows.length - next.length }
  }

  throw storeError('store_not_implemented', `未知方法 ${method}`)
}
