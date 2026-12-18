import { loadAppUpdateManifestUrl } from './settings.ts'
import { checkAppUpdate, hasAppUpdateBridge } from './transport.ts'
import { t } from '../i18n/runtime.ts'
import type { AppUpdateCheckResult } from './types.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const AUTO_CHECK_STORAGE_KEY = 'sepzok.appUpdate.autoCheck.v1'
export const AUTO_CHECK_BADGE_EVENT = 'sepzok-app-update-badge'
export const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000
/** Retry sooner when check was skipped only because manifest URL was missing. */
export const MISSING_URL_BACKOFF_MS = 15 * 60 * 1000
export const AUTO_CHECK_DELAY_MIN_MS = 30_000
export const AUTO_CHECK_DELAY_MAX_MS = 600_000

export interface AppUpdateAutoCheckState {
  enabled: boolean
  /**
   * Set only when the user turns auto-check off in Settings.
   * Distinguishes explicit opt-out from legacy “disabled due to missing URL”.
   */
  optedOutByUser: boolean
  lastAutoCheckAt: number
  updateAvailable: boolean
  remoteVersionCode?: number
  remoteVersionName?: string
}

const DEFAULT_STATE: AppUpdateAutoCheckState = {
  enabled: true,
  optedOutByUser: false,
  lastAutoCheckAt: 0,
  updateAvailable: false,
}

function emitBadgeChanged(): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(AUTO_CHECK_BADGE_EVENT))
  } catch {
    /* ignore */
  }
}

export function defaultAutoCheckState(): AppUpdateAutoCheckState {
  return { ...DEFAULT_STATE }
}

/**
 * Resolve enabled flag from stored JSON.
 * - Explicit opt-out (`optedOutByUser`) stays off.
 * - Legacy `enabled: false` with no opt-out and no manifest URL → treat as
 *   old auto-disable-on-missing-URL and restore default on.
 * - Legacy `enabled: false` with a configured URL → keep off (likely user).
 */
export function resolveEnabledFromStored(
  parsed: Partial<AppUpdateAutoCheckState>,
  manifestUrl: string,
): { enabled: boolean; optedOutByUser: boolean } {
  if (parsed.optedOutByUser === true) {
    return { enabled: false, optedOutByUser: true }
  }
  if (parsed.enabled === true) {
    return { enabled: true, optedOutByUser: false }
  }
  if (parsed.enabled === false) {
    const url = manifestUrl.trim()
    if (!url) {
      // Legacy path: performAutoCheck used to force enabled off when URL missing.
      return { enabled: true, optedOutByUser: false }
    }
    return { enabled: false, optedOutByUser: false }
  }
  // No enabled field / unknown → default on
  return { enabled: true, optedOutByUser: false }
}

export function loadAutoCheckState(): AppUpdateAutoCheckState {
  try {
    if (typeof localStorage === 'undefined') return defaultAutoCheckState()
    const raw = hostStorageGet(AUTO_CHECK_STORAGE_KEY)
    if (!raw) return defaultAutoCheckState()
    const parsed = JSON.parse(raw) as Partial<AppUpdateAutoCheckState>
    const { enabled, optedOutByUser } = resolveEnabledFromStored(
      parsed,
      loadAppUpdateManifestUrl(),
    )
    const state: AppUpdateAutoCheckState = {
      enabled,
      optedOutByUser,
      lastAutoCheckAt:
        typeof parsed.lastAutoCheckAt === 'number' &&
        Number.isFinite(parsed.lastAutoCheckAt)
          ? parsed.lastAutoCheckAt
          : 0,
      updateAvailable: parsed.updateAvailable === true,
      remoteVersionCode:
        typeof parsed.remoteVersionCode === 'number'
          ? parsed.remoteVersionCode
          : undefined,
      remoteVersionName:
        typeof parsed.remoteVersionName === 'string'
          ? parsed.remoteVersionName
          : undefined,
    }
    // Persist one-time migration (legacy missing-URL disable → default on).
    const legacyDisabled =
      parsed.enabled === false && parsed.optedOutByUser !== true
    if (legacyDisabled && state.enabled === true) {
      try {
        saveAutoCheckState(state)
      } catch {
        /* ignore persist failure; in-memory state is still correct */
      }
    }
    return state
  } catch {
    return defaultAutoCheckState()
  }
}

export function saveAutoCheckState(state: AppUpdateAutoCheckState): void {
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.appUpdate.localStorageSaveAutoCheck'))
  }
  const next: AppUpdateAutoCheckState = {
    enabled: state.enabled === true,
    optedOutByUser: state.optedOutByUser === true,
    lastAutoCheckAt:
      typeof state.lastAutoCheckAt === 'number' &&
      Number.isFinite(state.lastAutoCheckAt)
        ? state.lastAutoCheckAt
        : 0,
    updateAvailable: state.updateAvailable === true,
  }
  if (typeof state.remoteVersionCode === 'number') {
    next.remoteVersionCode = state.remoteVersionCode
  }
  if (typeof state.remoteVersionName === 'string') {
    next.remoteVersionName = state.remoteVersionName
  }
  hostStorageSet(AUTO_CHECK_STORAGE_KEY, JSON.stringify(next))
  emitBadgeChanged()
}

/**
 * Enable auto-check. Requires a configured manifest URL (caller should ensure).
 * Throws if URL missing.
 */
export function setAutoCheckEnabled(enabled: boolean): AppUpdateAutoCheckState {
  if (enabled) {
    const url = loadAppUpdateManifestUrl().trim()
    if (!url) {
      throw new Error(t('errors.appUpdate.autoCheckNeedsManifestUrl'))
    }
  }
  const cur = loadAutoCheckState()
  const next: AppUpdateAutoCheckState = {
    ...cur,
    enabled: enabled === true,
    optedOutByUser: enabled !== true,
  }
  saveAutoCheckState(next)
  return next
}

export function isAutoCheckDue(
  state: AppUpdateAutoCheckState,
  now: number,
): boolean {
  if (!state.enabled) return false
  if (!Number.isFinite(now)) return false
  const last = state.lastAutoCheckAt
  if (!Number.isFinite(last) || last <= 0) return true
  return now - last >= AUTO_CHECK_INTERVAL_MS
}

/** Stamp lastAutoCheckAt so the next due time is ~backoffMs from now. */
export function stampLastCheckWithBackoff(
  state: AppUpdateAutoCheckState,
  now: number,
  backoffMs: number,
): AppUpdateAutoCheckState {
  const backoff =
    typeof backoffMs === 'number' && Number.isFinite(backoffMs) && backoffMs > 0
      ? backoffMs
      : MISSING_URL_BACKOFF_MS
  const stamped = now - AUTO_CHECK_INTERVAL_MS + backoff
  return {
    ...state,
    lastAutoCheckAt: Math.min(now, Math.max(0, stamped)),
  }
}

/** Uniform delay in [min, max] ms. Inject rng for tests (returns [0,1)). */
export function pickAutoCheckDelayMs(
  rng: () => number = Math.random,
  minMs = AUTO_CHECK_DELAY_MIN_MS,
  maxMs = AUTO_CHECK_DELAY_MAX_MS,
): number {
  const u = rng()
  const unit = Number.isFinite(u) ? Math.min(1, Math.max(0, u)) : 0
  const span = Math.max(0, maxMs - minMs)
  return Math.floor(minMs + unit * span)
}

export function clearUpdateBadge(): AppUpdateAutoCheckState {
  const cur = loadAutoCheckState()
  if (!cur.updateAvailable) return cur
  const next: AppUpdateAutoCheckState = {
    ...cur,
    updateAvailable: false,
  }
  delete next.remoteVersionCode
  delete next.remoteVersionName
  saveAutoCheckState(next)
  return next
}

export function applyAutoCheckSuccess(
  state: AppUpdateAutoCheckState,
  result: Pick<
    AppUpdateCheckResult,
    'updateAvailable' | 'versionCode' | 'versionName'
  >,
  now: number,
): AppUpdateAutoCheckState {
  const next: AppUpdateAutoCheckState = {
    ...state,
    lastAutoCheckAt: now,
    updateAvailable: result.updateAvailable === true,
  }
  if (result.updateAvailable) {
    next.remoteVersionCode = result.versionCode
    next.remoteVersionName = result.versionName
  } else {
    delete next.remoteVersionCode
    delete next.remoteVersionName
  }
  return next
}

/** On failure: bump lastAutoCheckAt so we don't hammer; do not set red badge. */
export function applyAutoCheckFailure(
  state: AppUpdateAutoCheckState,
  now: number,
): AppUpdateAutoCheckState {
  return {
    ...state,
    lastAutoCheckAt: now,
    // keep prior updateAvailable if any — failure must not clear a known update,
    // and must not invent a new badge
  }
}

export type PerformAutoCheckResult =
  | {
      ok: true
      state: AppUpdateAutoCheckState
      updateAvailable: boolean
      result: AppUpdateCheckResult
    }
  | { ok: false; state: AppUpdateAutoCheckState; error: string }

/** Silent check used by the scheduler. Failures do not set the badge. */
export async function performAutoCheck(
  now: number = Date.now(),
): Promise<PerformAutoCheckResult> {
  const state = loadAutoCheckState()
  if (!state.enabled) {
    return { ok: false, state, error: t('errors.appUpdate.autoCheckDisabled') }
  }
  if (!hasAppUpdateBridge()) {
    return { ok: false, state, error: t('errors.appUpdate.bridgeUnavailable') }
  }
  const url = loadAppUpdateManifestUrl().trim()
  if (!url) {
    // Keep enabled; retry sooner than the full 24h interval once URL may exist.
    const next = stampLastCheckWithBackoff(state, now, MISSING_URL_BACKOFF_MS)
    saveAutoCheckState(next)
    return {
      ok: false,
      state: next,
      error: t('errors.appUpdate.manifestUrlNotConfigured'),
    }
  }
  try {
    const result = await checkAppUpdate(url)
    const next = applyAutoCheckSuccess(state, result, now)
    saveAutoCheckState(next)
    return {
      ok: true,
      state: next,
      updateAvailable: result.updateAvailable === true,
      result,
    }
  } catch (err) {
    const next = applyAutoCheckFailure(state, now)
    saveAutoCheckState(next)
    const message = err instanceof Error ? err.message : t('errors.appUpdate.autoCheckFailed')
    console.warn('[appUpdate] auto-check failed', message)
    return { ok: false, state: next, error: message }
  }
}

export function subscribeAutoCheckBadge(
  listener: () => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onCustom = () => listener()
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === AUTO_CHECK_STORAGE_KEY || ev.key === null) listener()
  }
  window.addEventListener(AUTO_CHECK_BADGE_EVENT, onCustom)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(AUTO_CHECK_BADGE_EVENT, onCustom)
    window.removeEventListener('storage', onStorage)
  }
}
