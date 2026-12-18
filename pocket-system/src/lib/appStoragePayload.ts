import { t } from './i18n/runtime.ts'

/**
 * App localStorage is copied into the running document on every open.
 * File bytes belong in sepzok.files, not in that copy.
 */
const FILE_DATA_URL = /data:[^;,\s]{1,120};base64,[A-Za-z0-9+/]{8,}/i

export function appStorageFilePayload(value: string): boolean {
  return FILE_DATA_URL.test(String(value ?? ''))
}

export function assertAppStorageValue(value: string): void {
  if (!appStorageFilePayload(value)) return
  throw new Error(t('errors.storage.fileInAppStorage'))
}

export function assertAppStorageSnapshot(
  snapshot: Record<string, string> | undefined,
): void {
  if (!snapshot) return
  for (const value of Object.values(snapshot)) {
    if (typeof value === 'string') assertAppStorageValue(value)
  }
}
