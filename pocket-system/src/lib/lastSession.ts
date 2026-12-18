/** Last host location. Survives process death via localStorage. */

import { isDiscoverPane, type DiscoverPane } from './discoverNav.ts'
import {
  pushPocketView,
  readPocketHistoryState,
  replacePocketView,
  type PocketHistoryExtras,
  type PocketHistoryView,
} from './navHistory.ts'
import { readDisplayQuery, readImportQuery, readOpenQuery } from './packageLinks.ts'
import { readShareQuery } from './shareTarget.ts'
import { isSettingsPage, type SettingsPage } from './settingsNav.ts'
import { isHostUiHot, runWhenHostIdle } from './hostUiLane.ts'
import type { AppView } from '../types.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'
import { LAST_SESSION_KEY } from './storageKeys.ts'

/** v2 drops v1 rows that home-screen shortcuts had already overwritten. */
export { LAST_SESSION_KEY }
/** Set when the system installer is launched; next boot is a fresh home. */
export const FRESH_START_AFTER_UPDATE_KEY = 'sepzok.appUpdate.freshStart'

/**
 * Home-screen shortcut / `?open=` launches share localStorage with the main
 * Sepzok icon. Resume-last-page is only for the main app — do not overwrite
 * that store from a shortcut session.
 */
let shortcutLaunchSession = false

export function markShortcutLaunchSession(): void {
  shortcutLaunchSession = true
}

export function isShortcutLaunchSession(): boolean {
  return shortcutLaunchSession
}

/** Test-only: module state survives between cases in the same process. */
export function resetShortcutLaunchSession(): void {
  shortcutLaunchSession = false
}

export function shouldSkipLastSessionWrite(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  return shortcutLaunchSession || Boolean(readOpenQuery(search))
}

export type LastSession = {
  view: AppView
  appId?: string
  presentation?: 'workbench' | 'standalone'
  settingsPage?: SettingsPage
  libraryDetailAppId?: string
  discoverPane?: DiscoverPane
}

const RESTORABLE_VIEWS = new Set<AppView>([
  'scene',
  'home',
  'run',
  'library',
  'chat',
  'discover',
  'studio',
  'draw',
  'voxel',
  'settings',
])

export function isRestorableView(view: string): view is AppView {
  return RESTORABLE_VIEWS.has(view as AppView)
}

export function appViewFromHistoryView(
  view: string | null | undefined,
): AppView {
  if (view === 'studio-chat') return 'studio'
  if (!view || view === 'home') return 'scene'
  if (isRestorableView(view) || view === 'onboarding') {
    return view
  }
  return 'scene'
}

export function lastSessionNeedsAppId(view: AppView): boolean {
  return view === 'run' || view === 'studio'
}

const TOP_TAB_VIEWS = new Set<AppView>([
  'scene',
  'library',
  'discover',
  'settings',
])

/**
 * Resume only bottom-tab tops and light apps. Nested settings / library
 * detail / discover panes and sibling modules fold into those.
 */
export function collapseLastSession(session: LastSession): LastSession {
  const view = session.view === 'home' ? 'scene' : session.view
  if (view === 'run') {
    const out: LastSession = { view: 'run' }
    if (session.appId) out.appId = session.appId
    if (
      session.presentation === 'workbench' ||
      session.presentation === 'standalone'
    ) {
      out.presentation = session.presentation
    }
    return out
  }
  if (view === 'chat') return { view: 'chat' }
  if (TOP_TAB_VIEWS.has(view)) return { view }
  return { view: 'scene' }
}

export function readForceHomeQuery(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  const params = new URLSearchParams(
    search.startsWith('?') ? search : search ? `?${search}` : '',
  )
  return params.get('home') === '1'
}

export function clearForceHomeQuery(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (!url.searchParams.has('home')) return
  url.searchParams.delete('home')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState(window.history.state, '', next)
}

export function hasLaunchOverride(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  return Boolean(
    readOpenQuery(search) ||
      readImportQuery(search) ||
      readShareQuery(search) ||
      readDisplayQuery(search) ||
      readForceHomeQuery(search),
  )
}

function trimId(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function captureLastSession(input: {
  view: AppView
  appId?: string | null
  presentation?: 'workbench' | 'standalone' | null
  settingsPage?: SettingsPage | null
  libraryDetailAppId?: string | null
  discoverPane?: DiscoverPane | null
}): LastSession | null {
  const view = input.view === 'home' ? 'scene' : input.view
  if (!isRestorableView(view)) return null
  const appId = trimId(input.appId)
  if (view === 'run' && !appId) return null
  const session: LastSession = { view }
  if (appId) session.appId = appId
  if (
    input.presentation === 'workbench' ||
    input.presentation === 'standalone'
  ) {
    session.presentation = input.presentation
  }
  return collapseLastSession(session)
}

export function parseLastSession(raw: unknown): LastSession | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  if (typeof rec.view !== 'string' || !isRestorableView(rec.view)) return null
  return captureLastSession({
    view: rec.view,
    appId: trimId(rec.appId) || null,
    presentation:
      rec.presentation === 'workbench' || rec.presentation === 'standalone'
        ? rec.presentation
        : null,
    settingsPage: isSettingsPage(rec.settingsPage) ? rec.settingsPage : null,
    libraryDetailAppId: trimId(rec.libraryDetailAppId) || null,
    discoverPane: isDiscoverPane(rec.discoverPane) ? rec.discoverPane : null,
  })
}

export function readLastSession(): LastSession | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = hostStorageGet(LAST_SESSION_KEY)
    if (!raw) return null
    return parseLastSession(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

let pendingLastSession: Parameters<typeof captureLastSession>[0] | null = null

function writeLastSessionNow(
  input: Parameters<typeof captureLastSession>[0],
): void {
  if (typeof localStorage === 'undefined') return
  if (shouldSkipLastSessionWrite()) return
  const session = captureLastSession(input)
  if (!session) return
  hostStorageSet(LAST_SESSION_KEY, JSON.stringify(session))
  void import('./durableStore/libraryChrome.ts').then((m) =>
    m.schedulePersistLibraryChrome(),
  )
}

export function persistLastSession(
  input: Parameters<typeof captureLastSession>[0],
  opts?: { immediate?: boolean },
): void {
  pendingLastSession = input
  if (opts?.immediate || !isHostUiHot()) {
    const next = pendingLastSession
    pendingLastSession = null
    if (next) writeLastSessionNow(next)
    return
  }
  runWhenHostIdle(() => {
    const next = pendingLastSession
    pendingLastSession = null
    if (next) writeLastSessionNow(next)
  }, 'persist_last_session')
}

export function clearLastSession(): void {
  if (typeof localStorage === 'undefined') return
  if (shouldSkipLastSessionWrite()) return
  hostStorageRemove(LAST_SESSION_KEY)
  void import('./durableStore/libraryChrome.ts').then((m) =>
    m.schedulePersistLibraryChrome(),
  )
}

export const LAST_SESSION_BOOT_ATTEMPT_KEY = 'sepzok.lastSession.bootAttempt'

let bootAttemptConsideredThisLoad = false

function sessionFingerprint(session: LastSession): string {
  return [session.view, session.appId ?? '', session.presentation ?? ''].join(
    ':',
  )
}

export function abandonFailedLastSession(): void {
  hostStorageRemove(LAST_SESSION_BOOT_ATTEMPT_KEY)
  if (shouldSkipLastSessionWrite()) return
  writeLastSessionNow({ view: 'scene' })
}

export function markLastSessionBootStable(): void {
  hostStorageRemove(LAST_SESSION_BOOT_ATTEMPT_KEY)
}

export function consumeBootRestoreAttempt(
  session: LastSession | null,
): LastSession | null {
  if (bootAttemptConsideredThisLoad) return session
  bootAttemptConsideredThisLoad = true
  if (!session || session.view === 'scene' || session.view === 'home') {
    return session
  }
  const fingerprint = sessionFingerprint(session)
  if (hostStorageGet(LAST_SESSION_BOOT_ATTEMPT_KEY) === fingerprint) {
    abandonFailedLastSession()
    return { view: 'scene' }
  }
  hostStorageSet(LAST_SESSION_BOOT_ATTEMPT_KEY, fingerprint)
  return session
}

/** Test-only: module flag survives between cases in the same process. */
export function resetBootAttemptConsideredThisLoad(): void {
  bootAttemptConsideredThisLoad = false
}

export function resolveColdStartSession(input: {
  launchOverride: boolean
  session: LastSession | null
}): LastSession | null {
  if (input.launchOverride) return null
  if (!input.session) return null
  return captureLastSession(input.session)
}

export function markFreshStartAfterUpdate(): void {
  if (typeof localStorage === 'undefined') return
  hostStorageSet(FRESH_START_AFTER_UPDATE_KEY, '1')
}

export function consumeFreshStartAfterUpdate(): boolean {
  if (hostStorageGet(FRESH_START_AFTER_UPDATE_KEY) !== '1') return false
  hostStorageRemove(FRESH_START_AFTER_UPDATE_KEY)
  return true
}

export function bootLastSession(): LastSession | null {
  if (readOpenQuery()) markShortcutLaunchSession()
  const otherOverride = Boolean(
    readOpenQuery() ||
      readImportQuery() ||
      readShareQuery() ||
      readDisplayQuery(),
  )
  const freshStart = otherOverride ? false : consumeFreshStartAfterUpdate()
  if (readForceHomeQuery() || freshStart) {
    abandonFailedLastSession()
    clearForceHomeQuery()
    return { view: 'scene' }
  }
  return consumeBootRestoreAttempt(
    resolveColdStartSession({
      launchOverride: hasLaunchOverride(),
      session: readLastSession(),
    }),
  )
}

export function historyViewForSession(view: AppView): PocketHistoryView | string {
  if (view === 'home') return 'scene'
  if (
    view === 'run' ||
    view === 'library' ||
    view === 'chat' ||
    view === 'discover' ||
    view === 'studio' ||
    view === 'project' ||
    view === 'draw' ||
    view === 'voxel' ||
    view === 'settings' ||
    view === 'scene'
  ) {
    return view
  }
  return 'scene'
}

export function lastSessionHistoryExtras(
  session: LastSession,
): PocketHistoryExtras {
  const extras: PocketHistoryExtras = {}
  if (session.view !== 'run') return extras
  if (session.appId) extras.appId = session.appId
  if (session.presentation) extras.presentation = session.presentation
  return extras
}

export function lastSessionRunStackDepth(
  session: LastSession | null,
): number {
  if (!session || historyViewForSession(session.view) !== 'run') return 0
  return session.presentation === 'standalone' ? 2 : 1
}

export function seedLastSessionHistory(session: LastSession): void {
  if (typeof history === 'undefined') return
  const view = historyViewForSession(session.view)
  const extras = lastSessionHistoryExtras(session)
  const existing = readPocketHistoryState()
  if (
    existing?.view === view &&
    (existing.appId ?? '') === (session.appId ?? '') &&
    (existing.presentation ?? 'workbench') ===
      (session.presentation ?? 'workbench') &&
    (existing.settingsPage ?? '') === (session.settingsPage ?? '') &&
    (existing.libraryDetailAppId ?? '') === (session.libraryDetailAppId ?? '') &&
    (existing.discoverPane ?? '') === (session.discoverPane ?? '') &&
    (view === 'scene' || history.length > 1)
  ) {
    return
  }
  // Cold start / process death only has the restored top. Leave a host
  // entry under nested views so system back returns to the host instead
  // of leaving the Android task (history.back() past the SPA → finish).
  if (view !== 'scene') {
    replacePocketView('scene')
    if (view === 'run' && session.presentation === 'standalone' && session.appId) {
      pushPocketView('run', {
        presentation: 'workbench',
        appId: session.appId,
      })
      pushPocketView('run', {
        presentation: 'standalone',
        appId: session.appId,
      })
      return
    }
    pushPocketView(view, extras)
    return
  }
  replacePocketView(view, extras)
}
