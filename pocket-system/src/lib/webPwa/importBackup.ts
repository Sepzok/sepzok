import { getApp, getAppStorageSnapshot, replaceAppStorage } from '../db.ts'
import { t } from '../i18n/runtime.ts'
import {
  parseWebPwaBackup,
  type WebPwaBackupPayload,
} from './backup.ts'

export async function pickWebPwaBackupFile(): Promise<File | null> {
  if (typeof document === 'undefined') return null
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.style.display = 'none'
    const finish = (file: File | null) => {
      input.remove()
      resolve(file)
    }
    input.addEventListener('change', () => {
      finish(input.files?.[0] ?? null)
    })
    input.addEventListener('cancel', () => finish(null))
    document.body.appendChild(input)
    input.click()
  })
}

export async function readWebPwaBackupFile(
  file: File,
): Promise<WebPwaBackupPayload> {
  const text = await file.text()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(t('library.apps.importBackup.badFile'))
  }
  const parsed = parseWebPwaBackup(raw)
  if (!parsed) throw new Error(t('library.apps.importBackup.badFile'))
  return parsed
}

/**
 * Merge backup storage into the library app's host-backed storage.
 */
export async function importWebPwaBackupToApp(
  appId: string,
  backup: WebPwaBackupPayload,
): Promise<{ keyCount: number }> {
  const app = await getApp(appId)
  if (!app) throw new Error(t('errors.home.appNotFound'))
  const current = await getAppStorageSnapshot(appId)
  const next = { ...current, ...backup.storage }
  await replaceAppStorage(appId, next)
  return { keyCount: Object.keys(backup.storage).length }
}

export async function pickAndImportWebPwaBackup(
  appId: string,
): Promise<{ keyCount: number } | null> {
  const file = await pickWebPwaBackupFile()
  if (!file) return null
  const backup = await readWebPwaBackupFile(file)
  return importWebPwaBackupToApp(appId, backup)
}
