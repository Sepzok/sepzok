import { CLOUD_BACKUP_AVAILABLE } from './backupAvailability.ts'
/**
 * Per-app cloud backups. A date list stores names only.
 * One object may upload as ordered parts and is stored as a single body.
 */

import { getCloudSessionToken as getCloudSessionTokenFromPrefs } from './prefs.ts'
import { fetchCloudWithSessionRetry } from './sessionAuth.ts'
import {
  CloudApiError,
  getCloudApiBase,
  requireCloud,
} from './commercial-core.ts'
import { ensureOfficialLegalAccepted } from '../legal/reconsent.ts'
import { businessProvider } from './auth.ts'
import { t } from '../i18n/runtime.ts'

export const USER_BACKUP_PART_MAX_BYTES = 5 * 1024 * 1024

export type BackupSnapshotSummary = {
  id: string
  createdAt: number
  appCount: number
  sizeBytes: number
}

export type BackupSnapshotItem = {
  objectId: string
  kind: 'app' | 'host'
  appId: string | null
  name: string
  sha256: string
  sizeBytes: number
}

export type BackupLibraryView = {
  apps: {
    objectId: string
    appId: string
    name: string
    sha256: string
    sizeBytes: number
    updatedAt: number
  }[]
  host: {
    objectId: string
    name: string
    sha256: string
    sizeBytes: number
    updatedAt: number
  } | null
  byteUsed: number
  byteLimit: number
}

function requireBackupService(): void {
  if (!CLOUD_BACKUP_AVAILABLE) {
    throw new CloudApiError(t('errors.cloud.notConfiguredOss', {
      feature: t('settings.page.online.appBackup'),
    }), 403, 'backup_unavailable')
  }
}

export async function cloudListBackupSnapshots(): Promise<{
  snapshots: BackupSnapshotSummary[]
  byteLimit: number
}> {
  requireBackupService()
  return businessProvider().businessApi('app_backup', '/v1/user-backups/snapshots')
}

export async function cloudGetBackupLibrary(): Promise<BackupLibraryView> {
  requireBackupService()
  return businessProvider().businessApi('app_backup', '/v1/user-backups/library')
}

export async function cloudGetBackupSnapshot(id: string): Promise<{
  snapshot: {
    id: string
    createdAt: number
    items: BackupSnapshotItem[]
  }
}> {
  requireBackupService()
  return businessProvider().businessApi(
    'app_backup',
    `/v1/user-backups/snapshots/${encodeURIComponent(id)}`,
  )
}

export async function cloudCreateBackupSnapshot(objectIds: string[]): Promise<{
  snapshot: BackupSnapshotSummary & { items?: BackupSnapshotItem[] }
}> {
  requireBackupService()
  return businessProvider().businessApi('app_backup', '/v1/user-backups/snapshots', {
    method: 'POST',
    body: JSON.stringify({ objectIds }),
  })
}

export async function cloudUploadBackupObject(input: {
  kind: 'app' | 'host'
  appId: string
  name: string
  body: Uint8Array
}): Promise<{ id: string }> {
  requireBackupService()
  const count = Math.max(1, Math.ceil(input.body.length / USER_BACKUP_PART_MAX_BYTES))
  let objectId = ''
  try {
    for (let index = 0; index < count; index += 1) {
      const start = index * USER_BACKUP_PART_MAX_BYTES
      const slice = input.body.subarray(start, start + USER_BACKUP_PART_MAX_BYTES)
      const copy = new Uint8Array(slice.byteLength)
      copy.set(slice)
      const headers: Record<string, string> = {
        'Content-Type': 'application/gzip',
        'x-backup-kind': input.kind,
        'x-backup-app-id': encodeURIComponent(input.appId),
        'x-backup-name': encodeURIComponent(input.name),
        'x-part-index': String(index),
        'x-part-count': String(count),
      }
      if (objectId) headers['x-object-id'] = objectId
      const res = await businessProvider().businessApi<{
        object: { id: string; status: string }
      }>('app_backup', '/v1/user-backups/objects', {
        method: 'POST',
        headers,
        body: new Blob([copy], { type: 'application/gzip' }),
      })
      objectId = res.object.id
    }
  } catch (err) {
    if (objectId) {
      await businessProvider()
        .businessApi(
          'app_backup',
          `/v1/user-backups/objects/${encodeURIComponent(objectId)}`,
          { method: 'DELETE' },
        )
        .catch(() => undefined)
    }
    throw err
  }
  return { id: objectId }
}

export async function cloudDownloadBackupObject(id: string): Promise<ArrayBuffer> {
  requireBackupService()
  await ensureOfficialLegalAccepted('app_backup')
  requireCloud('app_backup')
  const base = getCloudApiBase()!
  const token = getCloudSessionTokenFromPrefs()
  if (!token) {
    throw new CloudApiError(t('errors.cloud.loginRequired'), 401, 'unauthorized')
  }
  const res = await fetchCloudWithSessionRetry({
    url: `${base}/v1/user-backups/objects/${encodeURIComponent(id)}/blob`,
    accessToken: token,
    base,
  })
  if (!res.ok) {
    const text = await res.text()
    let message = t('errors.cloud.httpError', { status: res.status })
    try {
      const data = JSON.parse(text) as { message?: string }
      if (data.message) message = data.message
    } catch {
      /* keep */
    }
    throw new CloudApiError(message, res.status)
  }
  return res.arrayBuffer()
}

export async function cloudDeleteBackupSnapshot(id: string): Promise<void> {
  requireBackupService()
  await businessProvider().businessApi(
    'app_backup',
    `/v1/user-backups/snapshots/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}
