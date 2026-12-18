/**
 * Account-scoped in-memory / hint state cleared on workspace transfer.
 * Durable catalog lives in PrefixVfs; home snapshot + voice chat park separately.
 */
import { blankLightAppGrantsLive } from '../capability/lightAppGrants.ts'
import { clearLastOfficialCreateSpend } from '../studio/createQuotaRisk.ts'
import { clearCreateFloorsForWorkspaceSwitch } from '../studio/createSurfaceBridge.tsx'
import { clearStudioSessionsForWorkspaceSwitch } from '../studio/session.ts'
import { clearStudioRunLease } from '../studioRunLease.ts'
import { resetHomeCustomizeForWorkspaceSwitch } from '../homeCustomize/session.ts'
import { clearLibrarySearchRecent } from '../library/searchRecent.ts'
import { applySkin, clearSkinFoucIfStale, loadSkinId } from '../skin.ts'

/** Drop live sessions / drafts that must not cross cloud workspaces. */
export function resetAccountScopedSessionSurfaces(): void {
  resetHomeCustomizeForWorkspaceSwitch()
  clearStudioSessionsForWorkspaceSwitch()
  clearCreateFloorsForWorkspaceSwitch()
  clearStudioRunLease()
  clearLastOfficialCreateSpend()
  clearLibrarySearchRecent()
  blankLightAppGrantsLive()
}

/** After chrome restore: drop stale FOUC and re-apply the restored skin id. */
export function applyRestoredSkinChrome(): void {
  clearSkinFoucIfStale()
  applySkin(loadSkinId())
}
