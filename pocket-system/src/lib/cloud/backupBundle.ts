/**
 * Local backup zip: manifest.json plus one gzip per app and an optional host.gz.
 * Listing reads only the manifest.
 */

import { unzipSync, zipSync } from 'fflate'
import { sha256Hex } from '../bytes.ts'
import {
  USER_BACKUP_FORMAT,
  type UserBackupDocument,
} from './userBackup.ts'

export type BackupZipApp = {
  file: string
  appId: string
  name: string
  sha256: string
  sizeBytes: number
}

export type BackupZipManifest = {
  format: 'sepzok-backup-zip' | 'sepzok-record-backup-zip'
  version: 1 | 2
  apps: BackupZipApp[]
  host: { file: string; sha256: string; sizeBytes: number } | null
}

const MERGE_KEYS = [
  'scenes',
  'skins',
  'playPackages',
  'voxelPackages',
  'harnessSessions',
  'harnessRules',
  'grants',
  'library',
  'hostSettings',
  'hostChrome',
  'reminders',
  'alerts',
  'journal',
  'gateway',
  'siblingWorks',
] as const

const legacyEntries = new WeakSet<object>()
export function isLegacyBackupEntry(entry:object){return legacyEntries.has(entry)}

export function mergeBackupDocuments(docs: UserBackupDocument[]): UserBackupDocument {
  const merged: UserBackupDocument = {
    format: USER_BACKUP_FORMAT,
    version: docs.some(doc=>doc.version===4)?4:3,
    exportedAt: new Date().toISOString(),
    apps: [],
  }
  for (const doc of docs) {
    for(const entry of doc.apps || []) {
      if (merged.version===4 && doc.version<4 && entry.package?.app.files?.['db-schema.json']) {
        // Keep old entries distinguishable in a mixed selection. No data is not an empty database.
        const prior={...entry,recordData:entry.appDb?'included' as const:'excluded' as const}
        legacyEntries.add(prior)
        merged.apps.push(prior)
      } else merged.apps.push(entry)
    }
    for (const key of MERGE_KEYS) {
      const value = doc[key]
      if (value != null && merged[key] == null) {
        merged[key] = value as never
      }
    }
  }
  return merged
}

export async function buildBackupZip(input: {
  apps: { appId: string; name: string; gz: Uint8Array }[]
  records?:boolean
  hostGz?: Uint8Array | null
}): Promise<Uint8Array> {
  const manifest: BackupZipManifest = {
    format: input.records ? 'sepzok-record-backup-zip' : 'sepzok-backup-zip',
    version: input.records ? 2 : 1,
    apps: [],
    host: null,
  }
  const files: Record<string, Uint8Array> = {}
  for (let index = 0; index < input.apps.length; index += 1) {
    const app = input.apps[index]!
    const file = `apps/${index}.gz`
    files[file] = app.gz
    manifest.apps.push({
      file,
      appId: app.appId,
      name: app.name,
      sha256: await sha256Hex(app.gz),
      sizeBytes: app.gz.byteLength,
    })
  }
  if (input.hostGz && input.hostGz.byteLength) {
    files['host.gz'] = input.hostGz
    manifest.host = {
      file: 'host.gz',
      sha256: await sha256Hex(input.hostGz),
      sizeBytes: input.hostGz.byteLength,
    }
  }
  files['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest))
  return zipSync(files, { level: 0 })
}

export function listBackupZip(bytes: Uint8Array): BackupZipManifest {
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    throw Object.assign(new Error('backup_retired'), { code: 'backup_retired' })
  }
  if (!(bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    throw Object.assign(new Error('backup_retired'), { code: 'backup_retired' })
  }
  const files = unzipSync(bytes, {
    filter: (file) => file.name === 'manifest.json',
  })
  const raw = files['manifest.json']
  if (!raw) {
    throw Object.assign(new Error('backup_retired'), { code: 'backup_retired' })
  }
  const data = JSON.parse(new TextDecoder().decode(raw)) as BackupZipManifest
  if (!((data?.format === 'sepzok-backup-zip' && data.version===1) || (data?.format === 'sepzok-record-backup-zip' && data.version===2)) || !Array.isArray(data.apps)) {
    throw Object.assign(new Error('backup_retired'), { code: 'backup_retired' })
  }
  return data
}

export function readBackupZipEntry(bytes: Uint8Array, file: string): Uint8Array {
  const files = unzipSync(bytes, {
    filter: (entry) => entry.name === file,
  })
  const hit = files[file]
  if (!hit) {
    throw Object.assign(new Error('backup_missing'), { code: 'backup_missing' })
  }
  return hit
}
