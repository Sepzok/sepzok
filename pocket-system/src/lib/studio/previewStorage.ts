import { cancelAllAlertsForApp } from '../alerts.ts'
import { clearAppStorage } from '../db.ts'
import { durableTreeIfReady } from '../durableStore/runtime.ts'
import { releaseLightAppKeepAlive } from '../keepAlive/lightAppKeepAlive.ts'
import { cancelAllRemindersForApp } from '../reminders.ts'
import { isPreviewStorageAppId, PREVIEW_STORAGE_SUFFIX } from './previewStorageId.ts'

export { isPreviewStorageAppId, PREVIEW_STORAGE_SUFFIX }

/** Stable namespace for one app's Studio preview session. Not a real app id. */
export function previewStorageAppId(appId: string): string {
  const id = appId.trim()
  if (!id) return ''
  if (isPreviewStorageAppId(id)) return id
  return `${id}${PREVIEW_STORAGE_SUFFIX}`
}

async function ignoreDestroyError(task: Promise<unknown>): Promise<void> {
  try {
    await task
  } catch {
    /* leave must still navigate */
  }
}

/** Wipe trial storage and preview-scoped schedules. Never touch the real app id. */
export async function destroyPreviewStorage(appId: string): Promise<void> {
  const previewId = previewStorageAppId(appId)
  if (!isPreviewStorageAppId(previewId)) return
  try {
    const tree = await durableTreeIfReady()
    if (tree && await tree.clearPreviewObjectStore(previewId) === 'protected') return
  } catch {
    /* Leave must still navigate. Do not wipe an unverified namespace. */
    console.warn('Studio preview storage could not be verified')
    return
  }
  await ignoreDestroyError(clearAppStorage(previewId))
  await ignoreDestroyError(import('../runtime/privateDocument.ts').then(({ privateDocument }) =>
    privateDocument(previewId.slice(0, -PREVIEW_STORAGE_SUFFIX.length), true, 'removePrivate'),
  ))
  await ignoreDestroyError(cancelAllRemindersForApp(previewId))
  await ignoreDestroyError(cancelAllAlertsForApp(previewId))
  try {
    releaseLightAppKeepAlive(previewId)
  } catch {
    /* leave must still navigate */
  }
}
