/**
 * Durable-tree helpers for light-app object store (collections + blobs).
 */
import type { DbSnapshot } from '../appDbMigrate.ts'
import { joinRel } from './paths.ts'
import {
  readCollectionRows,
  writeCollectionRows,
  readDbMeta,
  writeDbMeta,
  parseDbSchemaManifest,
  storeError,
  type DbSchema,
  type StoreRecord,
} from './appObjectStore.ts'
import { DB_SCHEMA_FILE } from '../runtime/storeContract.ts'
import {
  ensureDir,
  readJson,
  writeBytesAtomic,
  writeJsonAtomic,
  type Vfs,
} from './vfs.ts'

import {bytesToBase64,base64ToBytes,sha256Hex,sha256HexText} from '../bytes.ts'
import {requireDbSchema,sanitizeValues,STORE_BLOB_MAX_BYTES} from './appObjectStore.ts'

import { pages } from './recordPages.ts'
import { validateUnifiedSnapshot } from './recordFileBackup.ts'
const COLLECTION_NAME_RE = /^[a-z][a-z0-9_]{0,63}$/
const BLOB_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/

export type AttachmentWriter = (id: string, bytes: Uint8Array) => Promise<void>
type Attachment = { mime: string; dataBase64: string; binary?: { size: number; sha256: string } }
// File handles are never accepted from JSON. Only a verified archive can supply them.
const sources = new WeakMap<AppDbBackupPayload, ReadonlyMap<string, Blob>>()
export function bindAttachmentSlices(data: AppDbBackupPayload, parts: Map<string, Blob>) {
  if (Object.isFrozen(data) || sources.has(data)) throw Error('备份文件不完整')
  sources.set(data, new Map(parts))
}

export type AppDbBackupPayload = {
  digest?:string
  schemaVersion: number
  collections: Record<string, unknown[]>
  blobs?: Record<string, Attachment>
}

function collectionFileName(entry: string): string | null {
  const base = entry.replace(/\\/g, '/').split('/').pop() || ''
  const m = base.match(/^([a-z][a-z0-9_]{0,63})\.json$/i)
  return m ? m[1]!.toLowerCase() : null
}

export async function loadDbSnapshotFromVfs(
  vfs: Vfs,
  appId: string,
  schema: DbSchema | null,
): Promise<DbSnapshot> {
  const collections: Record<string, StoreRecord[]> = {}
  const names = new Set<string>()
  if (schema) {
    for (const name of Object.keys(schema.collections)) names.add(name)
  }
  const dir = joinRel('apps', appId, 'db', 'collections')
  if (await vfs.exists(dir)) {
    const listed = await vfs.list(dir)
    for (const entry of listed) {
      const name = collectionFileName(entry)
      if (name) names.add(name)
    }
  }
  for (const name of names) {
    if (!COLLECTION_NAME_RE.test(name)) continue
    collections[name] = await readCollectionRows(vfs, appId, name)
  }
  return { collections }
}

export async function writeDbSnapshotToVfs(
  vfs: Vfs,
  appId: string,
  snapshot: DbSnapshot,
): Promise<void> {
  await ensureDir(vfs, joinRel('apps', appId, 'db', 'collections'))
  const written = new Set<string>()
  for (const [name, rows] of Object.entries(snapshot.collections)) {
    if (!COLLECTION_NAME_RE.test(name)) continue
    if ((name === 'records' || name === 'sz_tables') && snapshot.collections.sz_files &&
        snapshot.collections.sz_state && snapshot.collections.sz_tables && snapshot.collections.sz_parts)
      await pages(vfs, appId, name).rebuild(rows)
    else await writeCollectionRows(vfs, appId, name, rows)
    written.add(name)
  }
  const dir = joinRel('apps', appId, 'db', 'collections')
  if (await vfs.exists(dir)) {
    const listed = await vfs.list(dir)
    for (const entry of listed) {
      const name = collectionFileName(entry)
      if (!name || written.has(name)) continue
      await vfs.delete(joinRel(dir, `${name}.json`))
    }
  }
}

function blobBytesPath(appId: string, blobId: string): string {
  return joinRel('apps', appId, 'blobs', blobId)
}

function blobMetaPath(appId: string, blobId: string): string {
  return joinRel('apps', appId, 'blobs', `${blobId}.meta.json`)
}

async function readBackupBody(
  vfs: Vfs,
  appId: string,
  files: Record<string, string>,
  expected?: AppDbBackupPayload,
  emit?: AttachmentWriter,
): Promise<AppDbBackupPayload> {
  const schema = parseDbSchemaManifest(files[DB_SCHEMA_FILE])
  if (!schema) throw storeError('store_schema_mismatch','无法读取应用的数据定义')
  const meta = await readDbMeta(vfs, appId)
  const snapshot = await loadDbSnapshotFromVfs(vfs, appId, schema)
  const collections: Record<string, unknown[]> = {}
  for (const [name, rows] of Object.entries(snapshot.collections)) {
    collections[name] = rows.map(({__revision,...row})=>row)
  }
  const blobs: Record<string, Attachment> = Object.create(null)
  const blobDir = joinRel('apps', appId, 'blobs')
  if (await vfs.exists(blobDir)) {
    const listed = await vfs.list(blobDir)
    for (const entry of listed) {
      const base = entry.replace(/\\/g, '/').split('/').pop() || ''
      if (base.endsWith('.meta.json')) {
        if(!listed.includes(base.slice(0,-10))) throw storeError('store_blob_missing','附件不完整')
        continue
      }
      const blobId = base
      if (!BLOB_ID_RE.test(blobId)) throw storeError('store_corrupt','附件编号无效')
      const bytes = await vfs.readBytes(blobBytesPath(appId, blobId))
      if (!bytes?.length) throw storeError('store_blob_missing','无法读取附件')
      const metaHit = await readJson<{ mime?: string }>(
        vfs,
        blobMetaPath(appId, blobId),
      )
      const mime =
        typeof metaHit?.mime === 'string' && metaHit.mime.trim()
          ? metaHit.mime.trim()
          : ''
      if (!mime) throw storeError('store_corrupt','附件类型缺失')
      const original = expected?.blobs?.[blobId]
      if (emit || original?.binary) {
        if (bytes.byteLength > STORE_BLOB_MAX_BYTES) throw Error('附件大小无效')
        const binary = { size: bytes.byteLength, sha256: await sha256Hex(bytes) }
        if (original && (original.binary?.sha256 !== binary.sha256 || original.binary.size !== binary.size))
          throw Error('应用数据恢复校验失败')
        await emit?.(blobId, bytes)
        blobs[blobId] = { mime, dataBase64: '', binary }
        continue
      }
      const encoded = bytesToBase64(bytes)
      if (expected && original?.dataBase64 !== encoded) throw Error('应用数据恢复校验失败')
      // Do not retain a second base64 copy when checking the staged transaction.
      blobs[blobId] = { mime, dataBase64: original?.dataBase64 ?? encoded }
    }
  }
  const data = {
    schemaVersion: meta.schemaVersion,
    collections,
    blobs: Object.keys(blobs).length ? blobs : undefined,
  }
  return data
}

export async function exportAppDbForBackup(vfs: Vfs, appId: string, files: Record<string, string>, emit?: AttachmentWriter) {
  const data = await readBackupBody(vfs, appId, files, undefined, emit)
  await validateBody(files, data, false, !!emit)
  return { ...data, digest: await sha256HexText(JSON.stringify(data)) }
}

// Copy the JSON graph before the first await. Strings (including large base64
// parts) are immutable and shared. Never cache a caller-owned mutable object.
function frozenCopy<T>(value: T): T {
  if (!value || typeof value !== 'object') return value
  const copy = Array.isArray(value)
    ? value.map(frozenCopy)
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, frozenCopy(item)]))
  return Object.freeze(copy) as T
}
const checkedSchemas = new WeakMap<AppDbBackupPayload, string>()

export async function prepareRestoreSnapshot(
  files: Record<string, string>, input: AppDbBackupPayload, requireDigest: boolean,
): Promise<AppDbBackupPayload> {
  const schema = files[DB_SCHEMA_FILE]
  if (schema && checkedSchemas.get(input) === schema && (!requireDigest || input.digest)) return input
  const snapshot = frozenCopy(input)
  const parts = sources.get(input)
  if (parts) sources.set(snapshot, parts)
  await validateBackup(files, snapshot, requireDigest)
  checkedSchemas.set(snapshot, schema!)
  return snapshot
}

function metadata(data: AppDbBackupPayload) {
  const { digest: _digest, ...body } = data
  if (body.blobs) {
    body.blobs = Object.fromEntries(Object.entries(body.blobs).map(
      ([key, blob]) => [key, { ...blob, dataBase64: '' }],
    ))
  }
  return JSON.stringify(body)
}

// The signed snapshot has already passed schema, graph and digest checks.
// Compare every staged part directly and verify all other fields in wire order.
export async function verifyRestoredSnapshot(
  vfs: Vfs, appId: string, files: Record<string, string>, snapshot: AppDbBackupPayload,
) {
  const data = await readBackupBody(vfs, appId, files, snapshot)
  if (!snapshot.digest) return validateBackup(files, data, false)
  if (metadata(data) !== metadata(snapshot)) throw Error('应用数据恢复校验失败')
}

export async function validateBackup(files:Record<string,string>,data:AppDbBackupPayload,requireDigest:boolean) {
  await validateBody(files, data, requireDigest, false)
}

async function validateBody(files: Record<string,string>, data: AppDbBackupPayload, requireDigest: boolean, exporting: boolean) {
  const schema=requireDbSchema(files)
  const bad=()=>{throw storeError('store_corrupt','应用记录备份不完整')}
  if(!data || data.schemaVersion!==schema.version || !data.collections || typeof data.collections!=='object' ||
    Array.isArray(data.collections) || (data.blobs!==undefined && (!data.blobs || typeof data.blobs!=='object' || Array.isArray(data.blobs)))) bad()
  const {digest,...body}=data
  if((requireDigest || digest!==undefined) && digest!==await sha256HexText(JSON.stringify(body)))bad()
  for(const [id,attachment] of Object.entries(data.blobs??{})){
    if(!BLOB_ID_RE.test(id) || typeof attachment?.mime!=='string' || !attachment.mime.trim() ||
       typeof attachment.dataBase64!=='string')bad()
    if (attachment.binary !== undefined) {
      const part = attachment.binary
      if (!part || attachment.dataBase64 || !Number.isSafeInteger(part.size) || part.size <= 0 ||
          part.size > STORE_BLOB_MAX_BYTES || typeof part.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(part.sha256)) bad()
      if (!exporting) {
        const slice = sources.get(data)?.get(id)
        if (!data.digest || !slice || slice.size !== part.size ||
            await sha256Hex(new Uint8Array(await slice.arrayBuffer())) !== part.sha256) bad()
      }
      continue
    }
    if (!attachment.dataBase64) bad()
    // Check canonical encoding without converting every byte to a JS string twice.
    const binary = atob(attachment.dataBase64)
    if (!binary.length || binary.length > STORE_BLOB_MAX_BYTES || btoa(binary) !== attachment.dataBase64) bad()
  }
  await validateUnifiedSnapshot(schema, data)
  for(const name of Object.keys(schema.collections)) if(!Array.isArray(data.collections[name]))bad()
  for(const [name,rows] of Object.entries(data.collections)){
    const def=schema.collections[name]
    if(!Object.prototype.hasOwnProperty.call(schema.collections,name) || !Array.isArray(rows))bad()
    const ids=new Set<string>()
    for(const value of rows){
      const row=value as StoreRecord
      if(typeof row?.id!=='string'||!row.id.trim()||ids.has(row.id))bad()
      ids.add(row.id)
      const {__revision,...values}=row
      sanitizeValues(def,values,{partial:false})
      for(const [key,field] of Object.entries(def.fields)) {
        if(field.type==='blobRef' && row[key]!=null && !Object.prototype.hasOwnProperty.call(data.blobs??{},String(row[key])))bad()
      }
    }
  }
}

export async function importAppDbFromBackup(
  vfs: Vfs,
  appId: string,
  payload: AppDbBackupPayload,
): Promise<void> {
  if (!payload || typeof payload !== 'object') {
    throw storeError('store_schema_mismatch', '备份对象库数据无效')
  }
  const collections: Record<string, StoreRecord[]> = {}
  for (const [name, rows] of Object.entries(payload.collections || {})) {
    if (!COLLECTION_NAME_RE.test(name) || !Array.isArray(rows)) continue
    collections[name] = (rows as StoreRecord[]).map(r=>({...r,__revision:crypto.randomUUID()}))
  }
  await writeDbSnapshotToVfs(vfs, appId, { collections })
  const version = Number(payload.schemaVersion)
  await writeDbMeta(vfs, appId, {
    schemaVersion:
      Number.isInteger(version) && version >= 1 ? version : 1,
  })
  await ensureDir(vfs, joinRel('apps', appId, 'blobs'))
  const blobs = payload.blobs
  if (!blobs || typeof blobs !== 'object') return
  for (const [blobId, row] of Object.entries(blobs)) {
    if (!BLOB_ID_RE.test(blobId) || !row || typeof row !== 'object') continue
    const mime =
      typeof row.mime === 'string' && row.mime.trim()
        ? row.mime.trim()
        : 'application/octet-stream'
    if (row.binary) {
      const slice = sources.get(payload)?.get(blobId)
      if (!slice || !vfs.writeSlice) throw Error('无法恢复附件')
      vfs.writeSlice(blobBytesPath(appId, blobId), slice, row.binary.sha256)
      await writeJsonAtomic(vfs, blobMetaPath(appId, blobId), { mime })
      continue
    }
    const b64 =
      typeof row.dataBase64 === 'string' ? row.dataBase64.trim() : ''
    if (!b64) continue
    const path = blobBytesPath(appId, blobId)
    if (vfs.writeBackupPart) vfs.writeBackupPart(path, b64)
    else await writeBytesAtomic(vfs, path, base64ToBytes(b64))
    await writeJsonAtomic(vfs, blobMetaPath(appId, blobId), { mime })
  }
}