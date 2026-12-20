import { sha256Hex } from '../bytes.ts'
import { readCollectionRows, sanitizeValues, storeError, writeCollectionRows,
  type DbSchema, type StoreCaps, type StoreRecord } from './appObjectStore.ts'
import { attachmentIds, checkVersion, fail, fileRepository, label } from './recordFiles.ts'
import { pages } from './recordPages.ts'
import { recordTransaction } from './recordTransaction.ts'
import type { Vfs } from './vfs.ts'
import { assertStoreRequestAllowed } from '../runtime/storePermission.ts'
import type { StoreMethod } from '../runtime/storeContract.ts'
import { runStoreMethod } from './appObjectStore.ts'

type Params = Record<string, unknown>
const owns = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
function object(value: unknown): Params {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype) fail('需要一组字段')
  return value as Params
}
function json(value: unknown) {
  JSON.stringify(value, (_, item) => {
    if (typeof item === 'undefined' || typeof item === 'number' && !Number.isFinite(item) ||
        item && typeof item === 'object' && !Array.isArray(item) && Object.getPrototypeOf(item) !== Object.prototype)
      fail('请把文件保存在附件中，其他字段使用普通数据')
    return item
  })
  return value
}
function pageNumber(value: unknown, fallback: number) {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) fail('分页参数无效')
  return value
}
export function isUnified(schema: DbSchema) {
  const c = schema.collections
  return !!(c.records?.fields.attachments && c.sz_state && c.sz_files && c.sz_tables && c.sz_parts?.fields.blob)
}
async function fingerprint(params: Params) {
  // A Blob has no enumerable bytes. Bind the receipt to its content as well as metadata.
  const files: Blob[] = []
  JSON.stringify(params, (_, value) => {
    if (value instanceof Blob) files.push(value)
    return value
  })
  const contents = []
  for (const file of files) {
    const hashes = []
    for (let i = 0; i < file.size; i += 1048576)
      hashes.push(await sha256Hex(new Uint8Array(await file.slice(i, i + 1048576).arrayBuffer())))
    contents.push({ hashes, type: file.type, name: 'name' in file ? file.name : null })
  }
  return { params, contents }
}

// Same dispatcher and transaction boundaries on device and in isolated previews.
export async function executeStore(disk: Vfs, appId: string, schema: DbSchema, method: StoreMethod,
  params: Params | undefined, caps: StoreCaps) {
  const p = params ?? {}
  assertStoreRequestAllowed({ appId, files: {}, method, params, caps })
  const unified = isUnified(schema)
  const readOnly = method === 'recordsV2'
    ? ['page', 'get', 'count', 'sum', 'value', 'fileList', 'fileRead'].includes(String(p.op))
    : ['search', 'read', 'getBlob'].includes(method)
  if (method === 'recordsV2' && !unified) fail('此项目使用自定义数据结构，请保留现有存储方式')
  if (unified && method !== 'recordsV2' && !readOnly) fail('请通过 records 保存项目数据')
  const rowWrite = method === 'create' || method === 'write'
  const unifiedWrite = method === 'recordsV2' && (p.op === 'add' || p.op === 'update')
  const fileWrite = method === 'recordsV2' && (p.op === 'fileSave' || p.op === 'fileRename')
  // Read internally only to verify the original result. Apply current grants
  // below, including when a retry happens after a read grant was revoked.
  async function reload(view: Vfs, id: string) {
    if (fileWrite) return (await fileRepository(view, appId)).list().find(file => file.id === id)
    if (unifiedWrite) return run(view, appId, schema, { table: p.table, op: 'get', id })
    try {
      return await runStoreMethod(view, appId, schema, 'read', { ...p, id }, { ...caps, read: true })
    } catch (error) {
      if ((error as { code?: string }).code === 'store_record_missing') return null
      throw error
    }
  }
  const request = typeof p.operationId === 'string' && p.operationId && !readOnly
    ? { key: p.operationId, body: { method, params: method === 'recordsV2' ? await fingerprint(p) : p },
        reload: rowWrite || unifiedWrite || fileWrite ? reload : undefined }
    : undefined
  const result = await recordTransaction(disk, appId, schema, view => method === 'recordsV2'
    ? run(view, appId, schema, p)
    : runStoreMethod(view, appId, schema, method, params, caps), 'access', request, { readOnly })
  if (!caps.read && (method === 'write' || (unifiedWrite && p.op === 'update'))) {
    const response = result as Params
    const row = method === 'write' ? response.record as Params : response
    const submitted = object(p.values)
    const visible = Object.fromEntries(Object.entries(row).filter(([key]) =>
      key === 'id' || (unifiedWrite && key === 'revision') || owns(submitted, key)))
    return method === 'write' ? { ...response, record: visible } : visible
  }
  return result
}

async function run(vfs: Vfs, appId: string, schema: DbSchema, p: Params) {
  const op = String(p.op)
  const fields = schema.collections
  if (['value', 'set', 'forget'].includes(op)) {
    if (!['settings', 'drafts', 'state'].includes(String(p.space))) fail('状态类别无效')
    const id = String(p.space) + ':' + label(p.key)
    const rows = await readCollectionRows(vfs, appId, 'sz_state')
    const pos = rows.findIndex(r => r.id === id)
    if (op === 'value') return pos < 0 ? { found: false } : { found: true, value: rows[pos]!.value }
    if (pos >= 0) rows.splice(pos, 1)
    if (op === 'set') {
      const saved = sanitizeValues(fields.sz_state!, { value: json(p.value) }, { partial: false })
      rows.push({ id, ...saved })
    }
    await writeCollectionRows(vfs, appId, 'sz_state', rows)
    return true
  }
  let repo: Awaited<ReturnType<typeof fileRepository>> | undefined
  async function files() { return repo ??= await fileRepository(vfs, appId) }
  if (op.startsWith('file')) {
    const f = await files()
    if (op === 'fileRead') return f.open(p.id)
    if (op === 'fileList') return f.list()
    let result
    if (op === 'fileSave') result = await f.save(p.file, p.name, true)
    else {
      const row = f.find(p.id)
      checkVersion(row, p.revision)
      if (op === 'fileRename') result = f.rename(row, p.name)
      else if (op === 'fileRemove') { await f.remove([row.id], true); result = true }
      else fail('未知文件操作')
    }
    await f.flush()
    return result
  }

  const table = label(p.table)
  const collection = table === 'records' ? 'records' : 'sz_tables'
  const index = pages(vfs, appId, collection)
  const entries = await index.load()
  const selected = entries.filter(e => e.table === table)
  async function expose(row: StoreRecord): Promise<Params> {
    const { extra, __revision, attachments, table: _table, ...data } = row
    const result: Params = { ...(extra as Params), ...data, revision: __revision }
    if (attachments != null) {
      const f = await files()
      result.attachments = attachmentIds(row).map(id => f.info(f.find(id)))
    }
    return result
  }
  const item = selected.find(e => e.id === p.id)
  if (op === 'get') return item ? expose(await index.read(item)) : null
  if (['page', 'count', 'sum'].includes(op)) {
    const opts = object(p.options ?? {})
    const where = Object.entries(object(opts.where ?? {}))
    const key = label(opts.orderBy ?? 'createdAt')
    const offset = pageNumber(opts.offset, 0)
    const limit = pageNumber(opts.limit, 50)
    const desc = (opts.direction ?? 'desc') !== 'asc'
    const direct = !where.length && key === 'createdAt' && desc
    if (direct && op === 'count') return selected.length
    const source = direct && op === 'page' ? selected.slice(offset, offset + limit) : selected
    const matches: Params[] = []
    let total = 0, sum = 0
    for (const e of source) {
      const row = await expose(await index.read(e))
      if (!where.every(([k, v]) => owns(row, k) && row[k] === v)) continue
      total++
      if (op === 'sum') {
        const n = row[label(p.field)]
        if (n != null && typeof n !== 'number') fail('只能合计数字')
        if (typeof n === 'number') sum += n
      } else if (op === 'page') matches.push(row)
    }
    if (op === 'sum') return sum
    if (op === 'count') return total
    if (direct) return { records: matches, total: selected.length }
    matches.sort((a, b) => {
      const l = a[key], r = b[key]
      if (l === r) return 0
      if (l == null || r == null) return l == null ? 1 : -1
      return (l < r ? -1 : 1) * (desc ? -1 : 1)
    })
    return { records: matches.slice(offset, offset + limit), total }
  }

  if (!['add', 'remove', 'update'].includes(op)) fail('未知记录操作')
  if (op !== 'add' && !item) throw storeError('store_record_missing', '记录不存在')
  const prior = op !== 'add' && item ? await index.read(item) : undefined
  if (prior) checkVersion(prior, p.revision)
  const oldIds = prior ? attachmentIds(prior) : []
  if (op === 'remove' && item) entries.splice(entries.indexOf(item), 1)
  let saved: StoreRecord | undefined
  if (op === 'remove') {
    await index.erase(prior!.id)
  } else {
    const input = object(p.values)
    const next: Params = { ...prior, createdAt: prior?.createdAt ?? Date.now() }
    delete next.__revision
    const extra: Params = { ...(prior?.extra as Params) }
    for (const [key, value] of Object.entries(input)) {
      if (key === 'attachments') { next.attachments = await (await files()).attach(value); continue }
      if (['id', 'revision', '__revision'].includes(key)) continue
      if (key in Object.prototype) fail('字段名无效')
      if (key === 'createdAt' || collection === 'records' && ['title','detail','amount','done'].includes(key)) next[key] = value
      else extra[key] = json(value)
    }
    if (collection !== 'records') next.table = table
    next.extra = extra
    const values = sanitizeValues(fields[collection]!, next, { partial: false })
    saved = { ...values, id: prior?.id ?? crypto.randomUUID(), __revision: crypto.randomUUID() }
    await index.put(saved)
    if (prior && item) entries[entries.indexOf(item)] = index.entry(saved)
    else entries.unshift(index.entry(saved))
  }
  await index.save(entries)
  if (oldIds.length && (!saved || owns(object(p.values), 'attachments'))) await (await files()).remove(oldIds)
  if (repo) await repo.flush()
  return saved ? expose(saved) : { removed: 1 }
}
