import { clearAllApps } from './db.ts'
import { resetDurableRuntime } from './durableStore/runtime.ts'
import { ensureActiveHome } from './homes.ts'
import { applyLiveChrome } from './workspace/chrome.ts'
import { readAppliedWorkspaceId } from './workspace/id.ts'
import { clearNativeWorkspaceNotify } from './workspace/notify.ts'
import { clearWorkspaceSecrets } from './workspace/secrets.ts'

/**
 * Wipe the current workspace (tree + leftover IDB) and that workspace's
 * API/connection secrets. Keeps cloud login — same keep-list idea as
 * resetHostSettings.
 */
export async function clearLocalData(): Promise<void> {
  await clearAllApps()
  try {
    const { clearAllScenes } = await import('./scene/sceneDb.ts')
    await clearAllScenes()
  } catch {
    /* scenes db may be missing */
  }
  applyLiveChrome({})
  clearWorkspaceSecrets(readAppliedWorkspaceId())
  await clearNativeWorkspaceNotify()
  resetDurableRuntime()
  await ensureActiveHome()
}
