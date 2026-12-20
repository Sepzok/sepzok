import { sha256Hex } from '../bytes.ts'
import { readCollectionRows, writeCollectionRows, storeError, type StoreRecord } from './appObjectStore.ts'
import { invalidData } from './recordPages.ts'
import { joinRel } from './paths.ts'
import { writeJsonAtomic, type Vfs } from './vfs.ts'

const CHUNK_SIZE = 1024 * 1024
const uuid = () => crypto.randomUUID()
export function fail(message: string): never {
  throw storeError('store_schema_mismatch', message)
}
export function checkVersion(row: StoreRecord, revision: unknown) {
  if (!revision || row.__revision !== revision) throw storeError('record_conflict', '内容已更新，请重新读取')
}
export function label(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 255) fail('请填写有效的名称')
  return value
}
export function validFileName(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= 255 && !/[\u0000-\u001f]/.test(value)
}
function fileName(value: unknown) {
  if (!validFileName(value)) fail('请填写有效的文件名')
  return value
}
export function attachmentIds(row: StoreRecord) {
  const ids = row.attachments ?? []
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')) invalidData()
  return ids as string[]
}
function chunks(row: StoreRecord) {
  if (!Array.isArray(row.chunks) || row.chunks.some(id => typeof id !== 'string')) invalidData()
  return row.chunks as string[]
}
export async function fileRepository(vfs: Vfs, appId: string) {
  const files = await readCollectionRows(vfs, appId, 'sz_files')
  const parts = await readCollectionRows(vfs, appId, 'sz_parts')
  let changed = false
  const path = (key: string) => joinRel('apps', appId, 'blobs', key)
  const find = (id: unknown) => files.find(f => f.id === id) ?? missing()
  function missing(): never { throw storeError('store_blob_missing', '找不到附件') }
  function info(row: StoreRecord) {
    const { id, name, mime, size, createdAt, __revision: revision } = row
    return { id, name, mime, size, createdAt, revision }
  }
  async function save(file: unknown, name?: unknown, pinned = false) {
    if (!(file instanceof Blob)) fail('请选择文件')
    const ids: string[] = []
    const row = {
      id: uuid(), name: fileName(name ?? ('name' in file ? file.name : 'file')),
      mime: file.type.trim() || 'application/octet-stream', size: file.size,
      createdAt: Date.now(), pinned, chunks: ids, __revision: uuid(),
    }
    for (let offset = 0; offset < file.size; offset += CHUNK_SIZE) {
      const slice = file.slice(offset, offset + CHUNK_SIZE)
      const id = uuid()
      const bytes = new Uint8Array(await slice.arrayBuffer())
      const hash = await sha256Hex(bytes)
      if (vfs.writeSlice) vfs.writeSlice(path(id), slice, hash)
      else await vfs.writeBytes(path(id), bytes)
      await writeJsonAtomic(vfs, path(id + '.meta.json'), { mime: row.mime })
      parts.push({ id, blob: id, hash })
      ids.push(id)
    }
    files.push(row)
    changed = true
    return info(row)
  }
  async function open(id: unknown) {
    const row = find(id)
    const slices: Blob[] = []
    for (const key of chunks(row)) {
      const part = parts.find(p => p.id === key)
      const bytes = await vfs.readBytes(path(key))
      if (!bytes || !part || await sha256Hex(bytes) !== part.hash) invalidData()
      slices.push(new Blob([new Uint8Array(bytes)]))
    }
    const data = new Blob(slices, { type: String(row.mime) })
    if (data.size !== row.size) invalidData()
    return data
  }
  async function attach(values: unknown) {
    if (!Array.isArray(values)) fail('附件应为文件列表')
    const ids = []
    for (const value of values) {
      if (value == null) continue
      ids.push(value instanceof Blob ? (await save(value)).id : find(typeof value === 'string' ? value : value.id).id)
    }
    return [...new Set(ids)]
  }
  async function remove(ids: string[], explicit = false) {
    if (!ids.length) return
    const used = new Set<string>()
    for (const name of ['records', 'sz_tables']) {
      for (const row of await readCollectionRows(vfs, appId, name)) {
        for (const id of attachmentIds(row)) used.add(id)
      }
    }
    for (const id of new Set(ids)) {
      const row = find(id)
      if (used.has(id)) {
        if (explicit) {
          if (!row.pinned) fail('仍有记录引用这个文件')
          // Drop the independent copy's ownership, never invalidate a live attachment.
          row.pinned = false
          row.__revision = uuid()
          changed = true
        }
        continue
      }
      if (row.pinned && !explicit) continue
      for (const key of chunks(row)) {
        const i = parts.findIndex(p => p.id === key)
        if (i < 0) invalidData()
        parts.splice(i, 1)
        await vfs.delete(path(key))
        await vfs.delete(path(key + '.meta.json'))
      }
      files.splice(files.indexOf(row), 1)
      changed = true
    }
  }
  async function flush() {
    if (!changed) return
    await writeCollectionRows(vfs, appId, 'sz_files', files)
    await writeCollectionRows(vfs, appId, 'sz_parts', parts)
  }
  function rename(row: StoreRecord, name: unknown) {
    row.name = fileName(name)
    row.__revision = uuid()
    changed = true
    return info(row)
  }
  return { find, info, open, save, attach, remove, flush, rename, list: () => files.map(info) }
}
