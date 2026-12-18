import type { PocketApp } from '../../types'
import type { LibraryPane, LibrarySurface } from '../../lib/navHistory'
import type { SettingsPage } from '../../lib/settingsNav.ts'

export interface LibraryViewProps {
  apps: PocketApp[]
  hasKey: boolean
  onRefresh: () => Promise<void>
  onOpen: (id: string, actionId?: string) => void
  onGoSettings: (page?: SettingsPage) => void
  onCreate?: () => void
  onGoBuiltin?: () => void
  onOpenSpeechSettings?: () => void
  /** Deep-link / external import result banner */
  externalMessage?: string
  externalError?: string
  /** Clear parent-owned success toast (e.g. bootMessage). */
  onClearExternalMessage?: () => void
  /** Clear parent-owned error toast (e.g. bootError). */
  onClearExternalError?: () => void
  onEditApp?: (app: PocketApp) => void
  onCreateFromPrompt?: (prompt: string, opts?: { name?: string }) => void
  draft?: { id: string; name: string; icon?: PocketApp['icon'] } | null
  onOpenDraft?: () => void
  /** Mine-app detail nested page (history-backed). */
  detailAppId?: string | null
  onOpenDetail?: (appId: string) => void
  onCloseDetail?: () => void
  onCastToDisplay?: (app: PocketApp) => void
  paneActive?: boolean
  librarySurface?: LibrarySurface
  libraryPane?: LibraryPane | null
  libraryPermissionAppId?: string | null
  onOpenLibraryPane?: (pane: LibraryPane) => void
  onOpenLibraryPermissionApp?: (appId: string) => void
  onCloseLibraryPermissionApp?: () => void
  onCloseLibraryPane?: () => void
}

export function libraryViewPropsFrozen(prev: LibraryViewProps, next: LibraryViewProps): boolean {
  // Freeze while covered by studio/home — App setState during open must not
  // recompute chatsListApps × n≈300 on every studio frame.
  if (!prev.paneActive && !next.paneActive) return true
  if (prev.paneActive !== next.paneActive) return false
  return (
    prev.apps === next.apps &&
    prev.draft === next.draft &&
    prev.librarySurface === next.librarySurface &&
    prev.detailAppId === next.detailAppId &&
    prev.externalMessage === next.externalMessage &&
    prev.externalError === next.externalError
  )
}
