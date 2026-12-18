/**
 * Native / WebView / JS / abnormal-exit from the installed app.
 * Written by NativeCrashLog (Kotlin / Swift); journaled on next launch
 * (peek → record → consume).
 */

import { recordIssue } from './issueJournal.ts'
import { redactText } from './redact.ts'

export type NativeCrashKind = 'uncaught' | 'webview_renderer' | string

export interface NativeCrashPayload {
  kind: NativeCrashKind
  message: string
  ts?: number
  stack?: string
  thread?: string
  didCrash?: boolean
  lastState?: string
  waitMs?: number
  lagMs?: number
  level?: number
  ageMs?: number
}

export type CrashIngestSnapshot = {
  hadFile: boolean
  wrote: boolean
  kinds: string[]
  at: number
}

const INGEST_KEY = 'sepzok.debug.crashIngest'

function hostBridgeToken(): string {
  return typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() || '' : ''
}

function readBridgeRaw(
  method: 'peekLastCrash' | 'consumeLastCrash' | 'peekCrashRing' | 'consumeCrashRing',
): string {
  if (typeof window === 'undefined') return ''
  try {
    const android = window.SepzokAndroid
    const ios = window.SepzokIos
    const token = hostBridgeToken()
    let raw: string | undefined
    // Member call — do not extract (Android @JavascriptInterface).
    switch (method) {
      case 'peekLastCrash':
        if (android && typeof android.peekLastCrash === 'function') raw = android.peekLastCrash(token)
        else if (ios && typeof ios.peekLastCrash === 'function') raw = ios.peekLastCrash(token)
        break
      case 'consumeLastCrash':
        if (android && typeof android.consumeLastCrash === 'function') raw = android.consumeLastCrash(token)
        else if (ios && typeof ios.consumeLastCrash === 'function') raw = ios.consumeLastCrash(token)
        break
      case 'peekCrashRing':
        if (android && typeof android.peekCrashRing === 'function') raw = android.peekCrashRing(token)
        else if (ios && typeof ios.peekCrashRing === 'function') raw = ios.peekCrashRing(token)
        break
      case 'consumeCrashRing':
        if (android && typeof android.consumeCrashRing === 'function') raw = android.consumeCrashRing(token)
        else if (ios && typeof ios.consumeCrashRing === 'function') raw = ios.consumeCrashRing(token)
        break
    }
    return typeof raw === 'string' ? raw : ''
  } catch {
    return ''
  }
}

export function peekNativeCrashRaw(): string {
  return readBridgeRaw('peekLastCrash')
}

function consumeNativeCrashRaw(): string {
  return readBridgeRaw('consumeLastCrash')
}

export function parseNativeCrashPayload(raw: string): NativeCrashPayload | null {
  const text = String(raw || '').trim()
  if (!text.startsWith('{')) return null
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>
    const message = redactText(String(parsed.message || '')).trim()
    if (!message) return null
    const kind = String(parsed.kind || 'uncaught').slice(0, 40)
    const stack =
      typeof parsed.stack === 'string' && parsed.stack.trim()
        ? redactText(parsed.stack).slice(0, 4000)
        : undefined
    const thread =
      typeof parsed.thread === 'string' && parsed.thread.trim()
        ? parsed.thread.trim().slice(0, 80)
        : undefined
    const ts = typeof parsed.ts === 'number' && Number.isFinite(parsed.ts) ? parsed.ts : undefined
    const didCrash = parsed.didCrash === true
    const lastState =
      typeof parsed.lastState === 'string' && parsed.lastState.trim()
        ? parsed.lastState.trim().slice(0, 24)
        : undefined
    const waitMs =
      typeof parsed.waitMs === 'number' && Number.isFinite(parsed.waitMs)
        ? parsed.waitMs
        : undefined
    const lagMs =
      typeof parsed.lagMs === 'number' && Number.isFinite(parsed.lagMs) ? parsed.lagMs : undefined
    const level =
      typeof parsed.level === 'number' && Number.isFinite(parsed.level) ? parsed.level : undefined
    const ageMs =
      typeof parsed.ageMs === 'number' && Number.isFinite(parsed.ageMs) ? parsed.ageMs : undefined
    return { kind, message, ts, stack, thread, didCrash, lastState, waitMs, lagMs, level, ageMs }
  } catch {
    return null
  }
}

export function peekNativeCrashPayload(): NativeCrashPayload | null {
  return parseNativeCrashPayload(peekNativeCrashRaw())
}

function parseCrashRing(raw: string): NativeCrashPayload[] {
  const text = String(raw || '').trim()
  if (!text.startsWith('[')) return []
  try {
    const arr = JSON.parse(text) as unknown
    if (!Array.isArray(arr)) return []
    return arr
      .map((row) => parseNativeCrashPayload(JSON.stringify(row)))
      .filter((row): row is NativeCrashPayload => row != null)
  } catch {
    return []
  }
}

function crashKey(row: NativeCrashPayload): string {
  return `${row.kind}|${row.ts ?? 0}|${row.message.slice(0, 80)}`
}

function collectCrashPayloads(): { rows: NativeCrashPayload[]; peeked: boolean } {
  const ring = parseCrashRing(readBridgeRaw('peekCrashRing'))
  const peekedRaw = peekNativeCrashRaw()
  const one = parseNativeCrashPayload(peekedRaw)
  const byKey = new Map<string, NativeCrashPayload>()
  for (const row of ring) byKey.set(crashKey(row), row)
  if (one) byKey.set(crashKey(one), one)
  if (byKey.size > 0) return { rows: [...byKey.values()], peeked: true }
  if (peekedRaw.trim() || ring.length) {
    return { rows: [], peeked: true }
  }
  const consumed = parseNativeCrashPayload(consumeNativeCrashRaw())
  return { rows: consumed ? [consumed] : [], peeked: false }
}

function crashLabel(kind: string): string {
  switch (kind) {
    case 'webview_renderer':
      return 'WebView 渲染进程退出'
    case 'dirty_exit':
      return '前台异常退出'
    case 'back_timeout':
      return '返回键超时'
    case 'low_memory':
      return '系统内存不足'
    case 'trim_memory':
      return '系统回收内存'
    case 'anr_suspect':
      return '主线程无响应'
    case 'js_uncaught':
    case 'js_unhandledrejection':
      return '页面脚本异常退出'
    default:
      return '应用闪退'
  }
}

function rememberCrashIngest(snap: CrashIngestSnapshot): void {
  try {
    sessionStorage.setItem(INGEST_KEY, JSON.stringify(snap))
  } catch {
    /* ignore */
  }
}

export function getLastCrashIngest(): CrashIngestSnapshot | null {
  try {
    const raw = sessionStorage.getItem(INGEST_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CrashIngestSnapshot
    if (typeof parsed.at !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

function journalCrash(payload: NativeCrashPayload): boolean {
  const record = recordIssue({
    kind: 'shell',
    message: `${crashLabel(payload.kind)}：${payload.message}`.slice(0, 2000),
    stack: payload.stack,
    formatted: JSON.stringify({
      kind: payload.kind,
      message: payload.message,
      thread: payload.thread,
      didCrash: payload.didCrash,
      lastState: payload.lastState,
      waitMs: payload.waitMs,
      lagMs: payload.lagMs,
      level: payload.level,
      ageMs: payload.ageMs,
      ts: payload.ts,
    }),
    tags: ['crash', payload.kind],
    ts: payload.ts,
  })
  void import('./autoUpload.ts')
    .then((m) => m.maybeAutoUploadIssue(record))
    .catch(() => {
      /* crash ingest must not throw */
    })
  return true
}

/** Read and journal native crash file + ring. Returns true when a row was written. */
export function ingestNativeCrashLogs(): boolean {
  const { rows, peeked } = collectCrashPayloads()
  if (rows.length === 0) {
    rememberCrashIngest({ hadFile: false, wrote: false, kinds: [], at: Date.now() })
    return false
  }
  try {
    const kinds: string[] = []
    for (const payload of rows) {
      journalCrash(payload)
      kinds.push(payload.kind)
    }
    if (peeked) {
      consumeNativeCrashRaw()
      readBridgeRaw('consumeCrashRing')
    }
    rememberCrashIngest({ hadFile: true, wrote: true, kinds, at: Date.now() })
    return true
  } catch {
    rememberCrashIngest({
      hadFile: true,
      wrote: false,
      kinds: rows.map((r) => r.kind),
      at: Date.now(),
    })
    return false
  }
}

export function persistJsCrash(kind: string, message: string, stack?: string): void {
  if (typeof window === 'undefined') return
  const payload = JSON.stringify({
    kind: kind.slice(0, 40),
    message: String(message || 'js error').slice(0, 500),
    stack: stack ? String(stack).slice(0, 4000) : undefined,
  })
  try {
    const android = window.SepzokAndroid
    if (android && typeof android.noteJsCrash === 'function') {
      android.noteJsCrash(hostBridgeToken(), payload)
      return
    }
    const ios = window.SepzokIos
    if (ios && typeof ios.noteJsCrash === 'function') {
      ios.noteJsCrash(hostBridgeToken(), payload)
    }
  } catch {
    /* native persist must not throw */
  }
}
