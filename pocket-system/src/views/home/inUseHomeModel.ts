import type { AppsIconShareTone } from '../../components/LibraryAppsIconCell'
import type { DshPhoneNavApi } from '../../dsh/dshPhoneNav.ts'
import { getMineShareScope, mineAppPackageKey } from '../../lib/mineBridge.ts'
import type { LibraryPane } from '../../lib/navHistory'
import type { SettingsPage } from '../../lib/settingsNav.ts'
import type { PocketApp } from '../../types'

export interface InUseDraft {
  id: string
  name: string
  icon?: PocketApp['icon']
}

export interface InUseHomeProps {
  apps: PocketApp[]
  /** Full catalog for home manage (active + archived). Defaults to apps. */
  organizeApps?: PocketApp[]
  draft?: InUseDraft | null
  hasKey?: boolean
  onRefresh?: () => Promise<void>
  onOpenApp: (id: string, actionId?: string) => void
  onOpenDraft?: () => void
  onCreate?: () => void
  onDiscover?: () => void
  /** Enter in-place home manage (not the library page). */
  onEnterHomeManage?: () => void
  onRemix?: (prompt: string, opts?: { name?: string; replayId?: string }) => void
  onEditApp?: (app: PocketApp) => void
  onReturnParked?: (appId: string) => void
  onHostScan?: () => Promise<void>
  /** Open the home conversation sheet (dock camera hands its photo over). */
  onOpenChat?: () => void
  onGoSettings?: (page: SettingsPage) => void
  onOpenLibraryPane?: (pane: LibraryPane) => void
  onOpenLibraryPermissionApp?: (appId: string) => void
  onCastToDisplay?: (app: PocketApp) => void
  paneActive?: boolean
  /**
   * DSH phone-frame chrome: register back / home / recent handlers.
   * Cleared on unmount (null).
   */
  bindPhoneNav?: (api: DshPhoneNavApi | null) => void
}

/** Only non-default share scope gets chrome — default「全部我的」stays unmarked. */
export function shareToneForLocalApp(app: {
  id: string
  packageKey?: string
}): AppsIconShareTone | null {
  const scope = getMineShareScope(mineAppPackageKey(app))
  if (scope.mode === 'peers') return 'mine-peers'
  return null
}

export function homePanePropsFrozen(prev: InUseHomeProps, next: InUseHomeProps): boolean {
  // Freeze while covered by library/studio — App setState must not rebuild
  // launcher cells × n≈300 on every studio frame.
  if (!prev.paneActive && !next.paneActive) return true
  if (prev.paneActive !== next.paneActive) return false
  return (
    prev.apps === next.apps &&
    prev.organizeApps === next.organizeApps &&
    prev.draft === next.draft &&
    prev.bindPhoneNav === next.bindPhoneNav &&
    prev.hasKey === next.hasKey
  )
}
