/** Lightweight History API stack for Android edge-swipe / system back → WebView.goBack(). */

import { isDiscoverPane, type DiscoverPane } from './discoverNav.ts'
import {
  isSettingsPage,
  type SettingsPage,
} from './settingsNav.ts'

export const LIBRARY_SURFACES = ['chats', 'manage'] as const
export type LibrarySurface = (typeof LIBRARY_SURFACES)[number]

export function isLibrarySurface(raw: unknown): raw is LibrarySurface {
  return raw === 'chats' || raw === 'manage'
}

export const LIBRARY_PANES = ['permissions', 'inspect-pick'] as const
export type LibraryPane = (typeof LIBRARY_PANES)[number]

export function isLibraryPane(raw: unknown): raw is LibraryPane {
  return raw === 'permissions' || raw === 'inspect-pick'
}

export function libraryPaneFromExtras(
  extras?: Pick<PocketHistoryExtras, 'libraryPane'> | null,
): LibraryPane | null {
  return extras?.libraryPane && isLibraryPane(extras.libraryPane)
    ? extras.libraryPane
    : null
}

/** History extra omitted → manage (dock manage / host.openLibrary). */
export function librarySurfaceFromExtras(
  extras?: Pick<PocketHistoryExtras, 'librarySurface'> | null,
): LibrarySurface {
  return extras?.librarySurface === 'chats' ? 'chats' : 'manage'
}

export type PocketHistoryView =
  | 'scene'
  | 'home'
  | 'run'
  | 'library'
  | 'chat'
  | 'discover'
  | 'studio'
  | 'project'
  | 'draw'
  | 'voxel'
  | 'studio-chat'
  | 'settings'
  | 'onboarding'
  | (string & {})

export type PocketHistoryExtras = {
  /** Settings drill-down page when view === 'settings'. */
  settingsPage?: SettingsPage
  /** Run presentation: workbench (bottom nav) vs standalone (immersive). */
  presentation?: 'workbench' | 'standalone'
  /** App id for view === 'run' (restore activeId on popstate). */
  appId?: string
  /** Library mine-app detail nested page when view === 'library'. */
  libraryDetailAppId?: string
  /** Library chats list vs manage grid. Missing means manage. */
  librarySurface?: LibrarySurface
  /** Manage nested pane (permissions hub / inspect picker). */
  libraryPane?: LibraryPane
  /** Permissions hub drill-down app when libraryPane === 'permissions'. */
  libraryPermissionAppId?: string
  /** Discover menu vs nested list when view === 'discover'. */
  discoverPane?: DiscoverPane
  /** Official catalog item detail when view === 'discover'. */
  discoverOfficialId?: string
  /**
   * Peer space-menu folder depth on scene (0 = root).
   * Edge-swipe / system back peels via History → popstate syncs the stack.
   */
  homeFolderDepth?: number
}

/** How goHome should unwind the History stack for nested run layers. */
export type GoHomeHistoryAction =
  | { kind: 'replace' }
  | { kind: 'go'; delta: number }

/**
 * Leave Studio toward the created/edited app without stacking
 * `studio` (and optional `studio-chat`) under `run`.
 *
 * - From an existing run: pop studio layers so back from the app
 *   does not return to modify.
 * - After create (studio sits on home/library): replace studio with
 *   run; pop `studio-chat` first when it is the top entry.
 */
export type StudioLeaveToRunAction =
  | { kind: 'replace' }
  | { kind: 'pop'; delta: number }
  | { kind: 'pop-then-replace'; delta: 1 }

export function resolveStudioLeaveToRunAction(opts: {
  topView: PocketHistoryView | string | null | undefined
  openedFromRun: boolean
  /** False when History has nothing under Studio — `history.go` is a no-op. */
  canPeel?: boolean
}): StudioLeaveToRunAction {
  const top = opts.topView
  if (opts.openedFromRun && (top === 'studio' || top === 'studio-chat')) {
    if (opts.canPeel === false) return { kind: 'replace' }
    return { kind: 'pop', delta: top === 'studio-chat' ? 2 : 1 }
  }
  if (top === 'studio-chat') return { kind: 'pop-then-replace', delta: 1 }
  return { kind: 'replace' }
}

/**
 * Leave Studio to Home without leaving library / discover / settings
 * under the home entry. A plain replace only swaps the top, so the next
 * system back (scene → unhandled → WebView.goBack) pops back into Apps.
 *
 * Peel Studio layers only (`studio` + optional `studio-chat`), then replace
 * whatever is revealed with Home. Do not `history.go(-(studio+host))`:
 * after a restore to Apps the stack is often just `[library, studio]`, and
 * `go(-2)` is out of range (no-op).
 */
export type StudioLeaveToHomeAction =
  | { kind: 'replace' }
  | { kind: 'pop-then-replace'; delta: number }

export function resolveStudioLeaveToHomeAction(opts: {
  topView: PocketHistoryView | string | null | undefined
  canPeel?: boolean
}): StudioLeaveToHomeAction {
  if (opts.canPeel === false) return { kind: 'replace' }
  const chat = opts.topView === 'studio-chat' ? 1 : 0
  return { kind: 'pop-then-replace', delta: 1 + chat }
}

/** Peel callback must not replace Home over an already-opened run. */
export function shouldReplaceHomeAfterStudioPeel(
  view: string | null | undefined,
): boolean {
  return view !== 'run'
}

/**
 * Leave a create conversation by peeling Studio layers so the previous
 * page (home, chats list, or the app that opened modify) comes back.
 * Do not replace the revealed page with RunView.
 */
export type StudioLeaveToBackAction =
  | { kind: 'home' }
  | { kind: 'pop'; delta: number }

export function resolveStudioLeaveToBackAction(opts: {
  topView: PocketHistoryView | string | null | undefined
  canPeel?: boolean
}): StudioLeaveToBackAction {
  if (opts.canPeel === false) return { kind: 'home' }
  if (opts.topView === 'studio-chat') return { kind: 'pop', delta: 2 }
  if (opts.topView === 'studio') return { kind: 'pop', delta: 1 }
  return { kind: 'home' }
}

/**
 * Host surface under Studio when it was opened (captured at open time).
 * Used to sync-replace on leave instead of waiting on WebView `history.go`.
 */
export type StudioLeaveRevealHost =
  | {
      view: 'library'
      librarySurface: LibrarySurface
      libraryDetailAppId?: string | null
      libraryPane?: LibraryPane | null
    }
  | { view: 'scene' }

/**
 * Paint destination for studio→back. Single-layer peel + known host →
 * sync History replace (catalog-scale); otherwise peel via `history.go`.
 */
export type StudioLeaveBackPaint =
  | { kind: 'home' }
  | { kind: 'replace'; reveal: StudioLeaveRevealHost }
  | { kind: 'pop'; delta: number }

export function resolveStudioLeaveBackPaint(opts: {
  action: StudioLeaveToBackAction
  reveal: StudioLeaveRevealHost | null
}): StudioLeaveBackPaint {
  if (opts.action.kind === 'home') return { kind: 'home' }
  if (
    opts.action.delta === 1 &&
    opts.reveal &&
    (opts.reveal.view === 'library' || opts.reveal.view === 'scene')
  ) {
    return { kind: 'replace', reveal: opts.reveal }
  }
  return { kind: 'pop', delta: opts.action.delta }
}

export function isStudioHistoryTop(
  view: PocketHistoryView | string | null | undefined,
): boolean {
  return view === 'studio' || view === 'studio-chat'
}

/**
 * Leave the Android task only from host home. Any other unhandled back
 * reloads host home — never WebView.goBack() (empty history → finish).
 */
export type UnhandledSystemBackAction = 'finish' | 'home'

export function resolveUnhandledSystemBackAction(
  lastView: string | null | undefined,
): UnhandledSystemBackAction {
  if (lastView === 'scene' || lastView === 'home') return 'finish'
  return 'home'
}

export type HostBackJsResult = '1' | 'exit' | 'home'

/**
 * Native evaluateJavascript contract. Missing / throw / `'home'` reload
 * host home. `false` / `'exit'` finish only from a live handler (home or
 * player run). Do not read stale `__sepzokLastBack.view`.
 */
export function resolveHostBackJsResult(handleBack: unknown): HostBackJsResult {
  if (typeof handleBack !== 'function') return 'home'
  try {
    const result = (handleBack as () => unknown)()
    if (result === true || result === '1') return '1'
    if (result === false || result === 'exit') return 'exit'
    return 'home'
  } catch {
    return 'home'
  }
}

/**
 * Track how many run history entries are stacked (landscape: workbench + standalone).
 * `pop` is for popstate; push/replace match navigateView modes.
 */
export function nextRunStackDepth(
  prevDepth: number,
  prevView: string,
  nextView: string,
  mode: 'push' | 'replace' | 'pop',
): number {
  if (mode === 'pop') {
    if (nextView === 'run') return Math.max(1, prevDepth - 1)
    return 0
  }
  if (nextView !== 'run') return 0
  if (mode === 'push') {
    return prevView === 'run' ? prevDepth + 1 : 1
  }
  // replace → run
  return prevView === 'run' ? Math.max(1, prevDepth) : 1
}

/** depth ≥ 2 (e.g. landscape underlayer) must history.go, not replace-top-only. */
export function goHomeHistoryAction(runStackDepth: number): GoHomeHistoryAction {
  if (runStackDepth >= 2) return { kind: 'go', delta: -runStackDepth }
  return { kind: 'replace' }
}

/** Resolve which app to show when popstate lands on run. */
export function resolveRunResumeAppId(options: {
  historyAppId?: string | null
  activeId?: string | null
  lastAppId?: string | null
}): string | null {
  for (const raw of [
    options.historyAppId,
    options.activeId,
    options.lastAppId,
  ]) {
    const id = typeof raw === 'string' ? raw.trim() : ''
    if (id) return id
  }
  return null
}

/**
 * How to stack a landscape run: always sync workbench underlayer (with appId)
 * then push standalone — never skip underlayer when already on workbench
 * (that left a stale appId and broke peel-to-gate).
 */
export function landscapeRunHistoryModes(currentViewIsRun: boolean): {
  underlayer: 'push' | 'replace'
  standalone: 'push'
} {
  return {
    underlayer: currentViewIsRun ? 'replace' : 'push',
    standalone: 'push',
  }
}

/**
 * Home-screen shortcut / `?open=` launch: always push workbench then
 * standalone so the boot host (scene) stays under the run stack.
 * Replacing the boot scene made system back leave the app.
 */
export function shortcutOpenHistoryModes(): {
  underlayer: 'push'
  standalone: 'push'
} {
  return { underlayer: 'push', standalone: 'push' }
}

/**
 * Guarantee a non-run host entry exists before stacking shortcut run.
 * Empty history or an already-replaced run top becomes `scene`.
 */
export function ensureHostEntryForShortcutOpen(): void {
  const cur = readPocketHistoryState()
  if (!cur || cur.view === 'run') {
    replacePocketView('scene')
  }
}

/** Port mailbox / host notice 「查看」: history contract before async openRun. */
export type OpenAppFromPortHost = {
  currentView: string
  setLastAppId: (id: string) => void
  setActiveId: (id: string) => void
  setAppPresentation: (presentation: 'workbench' | 'standalone') => void
  navigateView: (
    next: 'run',
    mode: 'push' | 'replace',
    extras: { presentation: 'workbench' | 'standalone'; appId: string },
  ) => void
  openRun: (id: string, opts?: { historyMode?: 'push' | 'replace' }) => void
}

export function openAppFromPort(appId: string, host: OpenAppFromPortHost): void {
  const onRun = host.currentView === 'run'
  if (onRun) {
    host.setLastAppId(appId)
    host.setActiveId(appId)
    host.setAppPresentation('workbench')
    host.navigateView('run', 'replace', {
      presentation: 'workbench',
      appId,
    })
    host.openRun(appId, { historyMode: 'replace' })
    return
  }
  host.openRun(appId)
}

export type PocketHistoryState = {
  pocket: true
  view: PocketHistoryView | string
} & PocketHistoryExtras

function isPocketState(raw: unknown): raw is PocketHistoryState {
  if (!raw || typeof raw !== 'object') return false
  const rec = raw as Record<string, unknown>
  if (rec.pocket !== true || typeof rec.view !== 'string') return false
  if (
    rec.settingsPage !== undefined &&
    !isSettingsPage(rec.settingsPage)
  ) {
    return false
  }
  if (
    rec.presentation !== undefined &&
    rec.presentation !== 'workbench' &&
    rec.presentation !== 'standalone'
  ) {
    return false
  }
  if (
    rec.appId !== undefined &&
    (typeof rec.appId !== 'string' || !rec.appId.trim())
  ) {
    return false
  }
  if (
    rec.libraryDetailAppId !== undefined &&
    (typeof rec.libraryDetailAppId !== 'string' || !rec.libraryDetailAppId)
  ) {
    return false
  }
  if (rec.librarySurface !== undefined && !isLibrarySurface(rec.librarySurface)) {
    return false
  }
  if (rec.libraryPane !== undefined && !isLibraryPane(rec.libraryPane)) {
    return false
  }
  if (
    rec.libraryPermissionAppId !== undefined &&
    (typeof rec.libraryPermissionAppId !== 'string' || !rec.libraryPermissionAppId)
  ) {
    return false
  }
  if (rec.discoverPane !== undefined && !isDiscoverPane(rec.discoverPane)) {
    return false
  }
  if (
    rec.discoverOfficialId !== undefined &&
    (typeof rec.discoverOfficialId !== 'string' || !rec.discoverOfficialId.trim())
  ) {
    return false
  }
  if (
    rec.homeFolderDepth !== undefined &&
    (typeof rec.homeFolderDepth !== 'number' ||
      !Number.isFinite(rec.homeFolderDepth) ||
      rec.homeFolderDepth < 0 ||
      Math.floor(rec.homeFolderDepth) !== rec.homeFolderDepth)
  ) {
    return false
  }
  return true
}

export function readPocketHistoryState(
  raw: unknown = history.state,
): PocketHistoryState | null {
  return isPocketState(raw) ? raw : null
}

export function pushPocketView(
  view: PocketHistoryView | string,
  extras?: PocketHistoryExtras,
): void {
  const state: PocketHistoryState = { pocket: true, view, ...extras }
  history.pushState(state, '', window.location.href)
}

export function replacePocketView(
  view: PocketHistoryView | string,
  extras?: PocketHistoryExtras,
): void {
  const state: PocketHistoryState = { pocket: true, view, ...extras }
  history.replaceState(state, '', window.location.href)
}

/** True when the current history entry is a Sepzok-managed view. */
export function isPocketHistoryTop(view?: PocketHistoryView): boolean {
  const cur = readPocketHistoryState()
  if (!cur) return false
  return view ? cur.view === view : true
}

/** True when History has an entry under the current page. */
export function canHistoryPeel(): boolean {
  return typeof history !== 'undefined' && history.length > 1
}

export type BackOrHomeResult = 'back' | 'home'

/**
 * Peel one History entry, or go to the host home when nothing is underneath.
 * `goHome` must update the React view (not History-only replace).
 */
export function backOrHome(goHome: () => void): BackOrHomeResult {
  if (canHistoryPeel()) {
    history.back()
    return 'back'
  }
  goHome()
  return 'home'
}

export type LeaveHostLauncherResult = 'home'

/**
 * Leave a dock-opened host page (library / discover / settings) to Home.
 * Do not `history.back()` here: Android WebView counts the boot document in
 * `history.length`, so `canHistoryPeel()` is often a false positive and
 * peel leaves the SPA (`finish()` → system launcher).
 */
export function leaveHostLauncherToHome(goHome: () => void): LeaveHostLauncherResult {
  goHome()
  return 'home'
}

/**
 * Close a nested history layer (e.g. studio-chat) without fighting popstate handlers.
 * Prefer history.back() when the top entry matches `view`; otherwise replace with `fallback`.
 */
export function dismissPocketView(
  view: PocketHistoryView,
  fallback: PocketHistoryView,
): void {
  if (isPocketHistoryTop(view)) {
    history.back()
    return
  }
  replacePocketView(fallback)
}

export function bindPopstate(
  handler: (state: PocketHistoryState | null) => void,
): () => void {
  const onPop = (event: PopStateEvent) => {
    handler(readPocketHistoryState(event.state))
  }
  window.addEventListener('popstate', onPop)
  return () => window.removeEventListener('popstate', onPop)
}
