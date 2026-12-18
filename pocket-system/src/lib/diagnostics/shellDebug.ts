/**
 * Shell navigation / orientation breadcrumbs.
 * - Always console.info (adb logcat / remote debug).
 * - Local journal only when Share Diagnostics is on, and only for real
 *   nav failures (orientation_fail / studio_blank / back_unhandled).
 *   Routine breadcrumbs stay in the ring / console / HUD so 运行记录
 *   is not flooded. They are not auto-uploaded.
 * - On-device HUD: only when localStorage pocket.debug.shell=1
 *   (设置 → 开发者选项 → 开发调试 → 开发调试条；默认关).
 */
import { isExperienceImproveEnabled } from '../cloud/serviceProfile.ts'
import {
  isShellDebugJournalPhase,
  issueJournalStorageBytes,
  recordIssue,
} from './issueJournal.ts'
import { redactText } from './redact.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export type ShellDebugPhase =
  | 'landscape_open'
  | 'landscape_standalone'
  | 'landscape_peel'
  | 'landscape_gate'
  | 'landscape_reenter'
  | 'orientation_apply'
  | 'orientation_fail'
  | 'back_handled'
  | 'back_unhandled'
  | 'studio_leave'
  | 'open_run'
  | 'open_standalone'
  | 'open_studio'
  | 'studio_blank'
  | 'popstate'
  | 'keepalive_start'
  | 'keepalive_skip'
  | 'keepalive_stop'
  | 'keepalive_resume'
  | 'settings_open'
  | 'settings_back'
  | 'settings_popstate'
  | 'settings_root_ready'
  | 'settings_root_painted'
  | 'tab_switch'
  | 'tab_painted'
  | 'studio_heap_compact'

export type ShellDebugEvent = {
  phase: ShellDebugPhase
  message?: string
  appId?: string
  tags?: string[]
  data?: Record<string, unknown>
  /** When false, console + HUD snapshot only (no journal row). */
  persist?: boolean
}

export type ShellDebugSnapshot = {
  phase: ShellDebugPhase
  message?: string
  appId?: string
  data?: Record<string, unknown>
  ts: number
}

const DEBUG_KEY = 'sepzok.debug.shell'
export const SHELL_DEBUG_RING_MAX = 40

let lastSnapshot: ShellDebugSnapshot | null = null
const ring: ShellDebugSnapshot[] = []
const listeners = new Set<() => void>()
let cachedApkVersion = ''

export function getCachedApkVersion(): string {
  return cachedApkVersion
}

export function setCachedApkVersion(version: string): void {
  cachedApkVersion = version
  notify()
}

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeShellDebug(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function getShellDebugSnapshot(): ShellDebugSnapshot | null {
  return lastSnapshot
}

export function getShellDebugRing(): ShellDebugSnapshot[] {
  return ring.slice()
}

/** Test hook. */
export function __resetShellDebugRingForTests(): void {
  ring.length = 0
  lastSnapshot = null
  cachedApkVersion = ''
  nativeMemCache = null
}

let nativeMemCache: { at: number; data: Record<string, number> } | null = null

function readNativeMemory(): Record<string, number> {
  const now = Date.now()
  if (nativeMemCache && now - nativeMemCache.at < 800) return nativeMemCache.data
  const data: Record<string, number> = {}
  try {
    let raw: string | undefined
    const android = window.SepzokAndroid
    const ios = window.SepzokIos
    if (android && typeof android.memoryInfo === 'function') {
      const token = window.__sepzokHostBridgeToken?.trim() || ''
      raw = android.memoryInfo(token)
    } else if (ios && typeof ios.memoryInfo === 'function') {
      raw = ios.memoryInfo(window.__sepzokHostBridgeToken?.trim() || '')
    }
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      for (const key of [
        'pssMB',
        'availMB',
        'totalMB',
        'thresholdMB',
        'lowMem',
        'studioHotFileCount',
        'studioHotFileChars',
        'javaUsedMB',
        'javaMaxMB',
      ] as const) {
        const n = Number(parsed[key])
        if (Number.isFinite(n)) data[key] = n
      }
    }
  } catch {
    /* bridge missing or invalid JSON */
  }
  nativeMemCache = { at: now, data }
  return data
}

export function hostRuntimeProbe(opts?: { nativeMem?: boolean }): Record<string, number> {
  const out: Record<string, number> = {}
  try {
    out.hist = history.length
  } catch {
    /* ignore */
  }
  const mem = (
    performance as Performance & {
      memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number }
    }
  ).memory
  if (mem) {
    out.usedMB = Math.round(mem.usedJSHeapSize / 1048576)
    out.limitMB = Math.round(mem.jsHeapSizeLimit / 1048576)
  }
  const journalBytes = issueJournalStorageBytes()
  if (journalBytes >= 0) {
    out.journalKB = Math.round(journalBytes / 1024)
  }
  if (opts?.nativeMem !== false) {
    Object.assign(out, readNativeMemory())
  }
  try {
    const waitMs = (window as Window & { __sepzokBackWaitMs?: number }).__sepzokBackWaitMs
    if (typeof waitMs === 'number' && Number.isFinite(waitMs)) out.backWaitMs = waitMs
  } catch {
    /* ignore */
  }
  return out
}

/** On-device HUD: explicit opt-in only (`pocket.debug.shell=1`). Default off. */
export function isShellDebugHudEnabled(): boolean {
  try {
    return hostStorageGet(DEBUG_KEY) === '1'
  } catch {
    return false
  }
}

export function setShellDebugHudEnabled(on: boolean): void {
  try {
    if (on) hostStorageSet(DEBUG_KEY, '1')
    else hostStorageRemove(DEBUG_KEY)
  } catch {
    /* ignore */
  }
  try {
    const heapBridge = window.SepzokAndroid
    if (heapBridge && typeof heapBridge.setHeapSampleVerbose === 'function') {
      const token = window.__sepzokHostBridgeToken?.trim() || ''
      heapBridge.setHeapSampleVerbose(token, on ? '1' : '0')
    }
  } catch {
    /* bridge missing */
  }
  notify()
}

function safeData(
  data: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!data) return undefined
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (v == null) continue
    if (typeof v === 'string') {
      out[k] = redactText(v).slice(0, 200)
      continue
    }
    if (
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      typeof v === 'undefined'
    ) {
      out[k] = v
      continue
    }
    try {
      out[k] = JSON.parse(
        redactText(JSON.stringify(v)).slice(0, 500),
      ) as unknown
    } catch {
      out[k] = String(v).slice(0, 120)
    }
  }
  return out
}

/**
 * Log a nav breadcrumb to the ring / console / HUD.
 * Journal only notable failures when experience-improve is on.
 */
export function reportShellDebug(event: ShellDebugEvent): void {
  const phase = event.phase
  const message = redactText(String(event.message || '')).slice(0, 500)
  const appId =
    typeof event.appId === 'string' && event.appId.trim()
      ? event.appId.trim().slice(0, 120)
      : undefined
  const data = safeData(event.data)
  const summary = [phase, message].filter(Boolean).join(': ').slice(0, 2000)

  lastSnapshot = {
    phase,
    message: message || undefined,
    appId,
    data,
    ts: Date.now(),
  }
  ring.push(lastSnapshot)
  if (ring.length > SHELL_DEBUG_RING_MAX) ring.splice(0, ring.length - SHELL_DEBUG_RING_MAX)
  notify()

  try {
    console.info(`[pocket:shell] ${summary}`, data ?? '')
  } catch {
    /* console may be unavailable */
  }

  if (event.persist === false) return
  if (!isShellDebugJournalPhase(phase)) return
  if (!isExperienceImproveEnabled()) return

  try {
    recordIssue({
      kind: 'shell',
      level: 'error',
      message: summary || `shell ${phase}`,
      appId,
      tags: ['shell_debug', phase, ...(event.tags || [])].slice(0, 12),
      formatted: JSON.stringify({
        phase,
        message: message || undefined,
        appId,
        data,
        ts: Date.now(),
      }),
    })
  } catch {
    /* localStorage may be unavailable */
  }
}
