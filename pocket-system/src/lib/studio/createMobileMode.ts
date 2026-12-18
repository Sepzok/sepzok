import type { HostUiKind } from '../hostUiKind.ts'
import type { CreatePageId } from './createSurfaces.ts'
import type { CreatePreviewMode } from './createPreviewStack.ts'

/**
 * When the first version becomes usable, open the preview page on every host UI.
 * (Older phone create was chat ↔ run only; preview is now a make step on mobile too.)
 */
export function shouldAutoOpenCreatePreviewPage(_hostUi: HostUiKind): boolean {
  return true
}

/** Phone: only chat ↔ fullscreen run. Desktop may step fullscreen → framed → im. */
export function createPreviewBackMode(
  mode: CreatePreviewMode,
  hostUi: HostUiKind,
): CreatePreviewMode {
  if (mode === 'fullscreen') {
    return hostUi === 'mobile' ? 'im' : 'framed'
  }
  if (mode === 'framed') return 'im'
  return 'im'
}

/**
 * System back from create-run underlay: reopen the create sheet.
 * Returns the mode to apply, or null when back should leave Studio / home instead
 * (plain sheet, or apps opened from Home via RunView).
 */
export function tryRestoreCreateSheetFromRunMode(
  mode: CreatePreviewMode,
  hostUi: HostUiKind,
): CreatePreviewMode | null {
  if (mode !== 'fullscreen' && mode !== 'framed') return null
  return createPreviewBackMode(mode, hostUi)
}

/**
 * Four-key 运行 / 去使用 target for create.
 * Every created app: collapse the sheet and reveal the running app under it
 * (create-preview). The home app has no sheet to fold away → open it directly.
 */
export type CreateModeRunTarget = 'create-preview' | 'open-run'

export function resolveCreateModeRunTarget(input: {
  isHomeApp: boolean
}): CreateModeRunTarget {
  return input.isHomeApp ? 'open-run' : 'create-preview'
}

/**
 * Peek-band dismiss / 运行 / header collapse share this gate.
 * Occupancy can lag behind the underlay (busy turn before latch); whenever the
 * peek already shows a runnable app, treat it as ready so dim-tap closes the sheet.
 */
export function resolveCreateModeOccupancyPreview(input: {
  occupancyIsPreview: boolean
  underlayReady: boolean
}): boolean {
  return input.occupancyIsPreview || input.underlayReady
}

/** Whether the 运行 segment may be pressed. */
export function isCreateModeRunEnabled(input: {
  target: CreateModeRunTarget
  /** create-preview needs a usable first version on the stage. */
  occupancyPreview: boolean
  /** open-run needs the host onUseApp hook. */
  canOpenRun: boolean
}): boolean {
  if (input.target === 'open-run') return input.canOpenRun
  return input.occupancyPreview
}

/**
 * Peek-band tap above the create sheet.
 * Ready → collapse into the live app; not ready → tell the user (HostToast).
 */
export type CreateRevealTapResult = 'enter' | 'not-ready'

export function resolveCreateRevealTap(input: {
  runEnabled: boolean
}): CreateRevealTapResult {
  return input.runEnabled ? 'enter' : 'not-ready'
}

/** Collapse the create sheet and reveal the running light app under it. */
export function collapseCreateWindowToRunningApp(input: {
  target: CreateModeRunTarget
  createPage: CreatePageId
  setCreatePage: (page: CreatePageId) => void
  setCreatePreviewMode: (mode: CreatePreviewMode) => void
  /**
   * Save the name and put the icon on home before / as the underlay shows.
   * Call even while createPending is still set — that flag clears only after
   * reveal; gating on it would skip the write forever.
   */
  persistCreateReveal: () => void
  /** @deprecated Kept for call-site stability; reveal no longer gates on it. */
  pendingCreate: boolean
  onUseApp: () => void
  persistLauncherReveal: () => Promise<void>
}): void {
  if (input.target === 'open-run') {
    void input.persistLauncherReveal().then(() => input.onUseApp())
    return
  }
  void input.pendingCreate
  input.persistCreateReveal()
  input.setCreatePreviewMode('fullscreen')
  if (input.createPage === 'preview') input.setCreatePage('process')
}
