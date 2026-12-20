import { base64ToBytes, sha256Hex } from '../bytes.ts'
import type { AppDbBackupPayload } from './appDbTree.ts'
import type { DbSchema, StoreRecord } from './appObjectStore.ts'
import { validFileName, attachmentIds } from './recordFiles.ts'
import { invalidData } from './recordPages.ts'
import { isUnified } from './recordsV2.ts'

// Validate the complete graph before replacing any live entries, including legacy unsigned imports.
export async function validateUnifiedSnapshot(schema: DbSchema, data: AppDbBackupPayload) {
  if (!isUnified(schema)) return
  const rows = (key: string) => {
    const values = data.collections[key]
    if (!Array.isArray(values) || values.some(v => !v || typeof v !== 'object')) invalidData()
    return values as StoreRecord[]
  }
  const files = rows('sz_files')
  const fileIds = new Set(files.map(row => row.id))
  const referenced = new Set<string>()
  for (const key of ['records', 'sz_tables']) {
    for (const row of rows(key)) {
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(row.id) || (key === 'sz_tables' && !row.table)) invalidData()
      for (const id of attachmentIds(row)) {
        if (!fileIds.has(id)) invalidData()
        referenced.add(id)
      }
    }
  }
  const parts = new Map(rows('sz_parts').map(p => [p.id, p]))
  const used = new Set<string>()
  for (const file of files) {
    if (!Array.isArray(file.chunks) || !validFileName(file.name) || typeof file.mime !== 'string' || !file.mime || file.mime !== file.mime.trim() ||
        !file.pinned && !referenced.has(file.id)) invalidData()
    let size = 0
    for (const key of file.chunks) {
      const part = parts.get(key)
      const blob = data.blobs?.[key]
      if (!part || part.blob !== key || !blob || used.has(key) || file.mime !== blob.mime) invalidData()
      used.add(key)
      if (blob.binary) {
        if (blob.binary.sha256 !== part.hash) invalidData()
        size += blob.binary.size
        continue
      }
      const bytes = base64ToBytes(blob.dataBase64)
      if (await sha256Hex(bytes) !== part.hash) invalidData()
      size += bytes.byteLength
    }
    if (size !== file.size) invalidData()
  }
  if (parts.size !== used.size || Object.keys(data.blobs ?? {}).length !== used.size) invalidData()
}
