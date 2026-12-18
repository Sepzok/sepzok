import { formatRuntimeErrors } from '../runtime.ts'
import { t } from '../i18n/runtime.ts'
import type { RuntimeErrorPayload } from '../../types.ts'
import { newId } from '../id.ts'
import { redactText } from './redact.ts'
import { clearUploadedIssueMarks } from './uploadCursor.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

function scheduleAutoUpload(record: IssueRecord): void {
  void import('./autoUpload.ts')
    .then((m) => m.maybeAutoUploadIssue(record))
    .catch(() => {
      /* auto-upload must not break journaling */
    })
}

export type IssueKind =
  | 'preview_runtime'
  | 'app_runtime'
  | 'agent_loop'
  | 'gateway'
  | 'lan'
  | 'share'
  | 'remind'
  | 'alert'
  | 'harness'
  | 'shell'
  | 'cloud'
  | 'host'
  | 'manual'
  | 'studio_heap_compact'

export const ISSUE_KINDS: IssueKind[] = [
  'preview_runtime',
  'app_runtime',
  'agent_loop',
  'gateway',
  'lan',
  'share',
  'remind',
  'alert',
  'harness',
  'shell',
  'cloud',
  'host',
  'manual',
  'studio_heap_compact',
]

export const ISSUE_LEVELS = ['debug', 'info', 'warning', 'error'] as const

export type IssueLevel = (typeof ISSUE_LEVELS)[number]

export function isIssueLevel(value: unknown): value is IssueLevel {
  return (
    value === 'debug' ||
    value === 'info' ||
    value === 'warning' ||
    value === 'error'
  )
}

/** Map journal / engine letters to a level. Unknown → fallback. */
export function normalizeIssueLevel(
  raw: unknown,
  fallback: IssueLevel = 'error',
): IssueLevel {
  if (isIssueLevel(raw)) return raw
  const token = String(raw ?? '')
    .trim()
    .toLowerCase()
  if (token === 'd' || token === 'dbg') return 'debug'
  if (token === 'i') return 'info'
  if (token === 'w' || token === 'warn') return 'warning'
  if (token === 'e' || token === 'err') return 'error'
  return fallback
}

/** Routine nav breadcrumbs stay in the debug ring; only these phases belong in 运行记录. */
export const SHELL_DEBUG_JOURNAL_PHASES = [
  'orientation_fail',
  'studio_blank',
  'back_unhandled',
] as const

export type ShellDebugJournalPhase = (typeof SHELL_DEBUG_JOURNAL_PHASES)[number]

export function isShellDebugJournalPhase(
  phase: string,
): phase is ShellDebugJournalPhase {
  return (SHELL_DEBUG_JOURNAL_PHASES as readonly string[]).includes(phase)
}

/** True for flood-prone 应用导航 breadcrumbs (not crashes / real nav failures). */
export function isRoutineShellDebugBreadcrumb(row: IssueRecord): boolean {
  if (row.kind !== 'shell') return false
  if (!row.tags.includes('shell_debug')) return false
  if (row.tags.includes('crash')) return false
  return !row.tags.some((tag) => isShellDebugJournalPhase(tag))
}

export interface IssueRecord {
  id: string
  ts: number
  kind: IssueKind
  /** Older journal rows without this field normalize to error. */
  level: IssueLevel
  appId?: string
  appName?: string
  message: string
  stack?: string
  formatted?: string
  tags: string[]
  /** Merged occurrence count; older journal rows without this field normalize to 1. */
  count: number
}

const STORAGE_KEY = 'sepzok.diagnostics.journal.v1'

type Listener = () => void
const listeners = new Set<Listener>()

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      // listeners must not break journal
    }
  }
}

export function subscribeIssueJournal(fn: Listener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Top stack frame name; shared with diagnostic pack aggregation. */
export function topFrameName(stack?: string): string {
  if (!stack) return ''
  const m = stack.match(/at\s+([A-Za-z0-9_$.]+)/)
  return m?.[1] || ''
}

function issueFingerprint(parts: {
  kind: IssueKind
  level: IssueLevel
  appId?: string
  message: string
  stack?: string
}): string {
  return [
    parts.kind,
    parts.level,
    parts.appId ?? '',
    parts.message.slice(0, 120),
    topFrameName(parts.stack),
  ].join('|')
}

function normalizeIssueRecord(v: unknown): IssueRecord | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Partial<IssueRecord>
  if (
    typeof r.id !== 'string' ||
    typeof r.ts !== 'number' ||
    typeof r.kind !== 'string' ||
    typeof r.message !== 'string' ||
    !Array.isArray(r.tags)
  ) {
    return null
  }
  const count =
    typeof r.count === 'number' && Number.isFinite(r.count) && r.count >= 1
      ? Math.floor(r.count)
      : 1
  return {
    id: r.id,
    ts: r.ts,
    kind: r.kind as IssueKind,
    level: normalizeIssueLevel(r.level),
    appId: typeof r.appId === 'string' ? r.appId : undefined,
    appName: typeof r.appName === 'string' ? r.appName : undefined,
    message: r.message,
    stack: typeof r.stack === 'string' ? r.stack : undefined,
    formatted: typeof r.formatted === 'string' ? r.formatted : undefined,
    tags: r.tags.filter((t): t is string => typeof t === 'string'),
    count,
  }
}

function readStored(): IssueRecord[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeIssueRecord)
      .filter((r): r is IssueRecord => r !== null)
  } catch {
    return []
  }
}

function dropRoutineShellBreadcrumbs(items: IssueRecord[]): IssueRecord[] {
  return items.filter((row) => !isRoutineShellDebugBreadcrumb(row))
}

/**
 * Rows kept after a failed localStorage write so 运行记录 still shows the
 * failure in this session. Cleared on a successful persist or clear.
 */
let memoryOverlay: IssueRecord[] | null = null

function readAll(): IssueRecord[] {
  if (memoryOverlay) return memoryOverlay
  const stored = readStored()
  const compacted = dropRoutineShellBreadcrumbs(stored)
  if (compacted.length !== stored.length) {
    persistItems(compacted)
    return memoryOverlay ?? compacted
  }
  return compacted
}

function writeAll(items: IssueRecord[]): void {
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.diagnostics.localStoragePersist'))
  }
  hostStorageSet(STORAGE_KEY, JSON.stringify(items))
  notify()
}

/** Persist journal rows; returns false when storage rejects the write. */
function tryWriteAll(items: IssueRecord[]): boolean {
  try {
    writeAll(items)
    return true
  } catch {
    // Quota / missing localStorage must not break soft-error UI paths.
    return false
  }
}

/**
 * Persist the journal. On quota / missing storage, drop oldest rows until
 * the write succeeds. If nothing can be written, keep the newest set in
 * memory so this session's 运行记录 is not empty.
 */
function persistItems(items: IssueRecord[]): void {
  let next = items
  for (;;) {
    if (tryWriteAll(next)) {
      memoryOverlay = null
      return
    }
    if (next.length <= 1) {
      // Storage cannot take even one row — keep the full list in memory.
      memoryOverlay = items
      notify()
      return
    }
    next = next.slice(1)
  }
}

export function listIssues(filter?: {
  appId?: string
  kind?: IssueKind
  level?: IssueLevel
}): IssueRecord[] {
  const all = readAll()
  let out = all.slice()
  if (filter?.appId) out = out.filter((i) => i.appId === filter.appId)
  if (filter?.kind) out = out.filter((i) => i.kind === filter.kind)
  if (filter?.level) out = out.filter((i) => i.level === filter.level)
  return out
}

export function recordIssue(
  input: Omit<IssueRecord, 'id' | 'ts' | 'tags' | 'count' | 'level'> & {
    tags?: string[]
    ts?: number
    level?: IssueLevel
  },
): IssueRecord {
  const message = redactText(input.message).slice(0, 2000)
  const stack = input.stack ? redactText(input.stack).slice(0, 4000) : undefined
  const formatted = input.formatted
    ? redactText(input.formatted).slice(0, 8000)
    : undefined
  const tags = input.tags ?? []
  const ts = input.ts ?? Date.now()
  const level = normalizeIssueLevel(input.level)
  const fingerprint = issueFingerprint({
    kind: input.kind,
    level,
    appId: input.appId,
    message,
    stack,
  })

  const all = readAll()
  const hitIndex = all.findIndex(
    (existing) =>
      issueFingerprint({
        kind: existing.kind,
        level: existing.level,
        appId: existing.appId,
        message: existing.message,
        stack: existing.stack,
      }) === fingerprint,
  )

  if (hitIndex >= 0) {
    const prev = all[hitIndex]!
    const merged: IssueRecord = {
      ...prev,
      ts,
      appName: input.appName ?? prev.appName,
      message,
      stack: stack ?? prev.stack,
      formatted: formatted ?? prev.formatted,
      tags: tags.length ? tags : prev.tags,
      count: prev.count + 1,
    }
    if (!isRoutineShellDebugBreadcrumb(merged)) {
      const next = [...all.slice(0, hitIndex), ...all.slice(hitIndex + 1), merged]
      persistItems(next)
    }
    return merged
  }

  const record: IssueRecord = {
    id: newId('issue'),
    ts,
    kind: input.kind,
    level,
    appId: input.appId,
    appName: input.appName,
    message,
    stack,
    formatted,
    tags,
    count: 1,
  }
  if (!isRoutineShellDebugBreadcrumb(record)) {
    persistItems([...all, record])
  }
  return record
}

/**
 * Record preview / light-app runtime errors — including console.error and
 * resource-load failures — so 轻应用运行时报错在「运行记录」里完整可查。
 * `autoUpload` stays consent + rate limited (see autoUpload.ts).
 */
export function recordPreviewRuntimeErrors(
  errors: RuntimeErrorPayload[],
  meta?: {
    appId?: string
    appName?: string
    kind?: 'preview_runtime' | 'app_runtime'
    /** Default true. */
    autoUpload?: boolean
  },
): void {
  const rows = errors.filter((e) => (e.message || '').trim())
  if (!rows.length) return
  const serious = rows.filter((e) => e.type !== 'console')
  const formatted = formatRuntimeErrors(rows)
  const first = serious[0] ?? rows[0]!
  const kind = meta?.kind ?? 'preview_runtime'
  const record = recordIssue({
    kind,
    level: serious.length ? 'error' : 'warning',
    appId: meta?.appId,
    appName: meta?.appName,
    message: first.message || 'preview runtime error',
    stack: first.stack,
    formatted,
    tags: [
      kind === 'app_runtime' ? 'run' : 'preview',
      ...(rows.some((e) => e.type === 'console') ? ['console'] : []),
    ],
  })
  if (meta?.autoUpload !== false) {
    scheduleAutoUpload(record)
  }
}

/**
 * Fingerprint for a light-app runtime error within one app session, so
 * repeated RunnerFrame flushes (which re-send the cumulative buffer) do not
 * inflate journal counts. `scope` should identify the app + reload.
 */
export function runtimeErrorFingerprint(
  e: RuntimeErrorPayload,
  scope: string,
): string {
  return [
    scope,
    e.type,
    (e.message || '').slice(0, 200),
    e.source || '',
    e.lineno || 0,
    topFrameName(e.stack),
  ].join('|')
}

/** Drop entries already recorded for this scope; returns the fresh ones. */
export function freshRuntimeErrorPayloads(
  seen: Set<string>,
  errors: RuntimeErrorPayload[],
  scope: string,
): RuntimeErrorPayload[] {
  const out: RuntimeErrorPayload[] = []
  for (const e of errors) {
    const key = runtimeErrorFingerprint(e, scope)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(e)
  }
  return out
}

export function recordAgentLoopError(
  message: string,
  meta?: { appId?: string; appName?: string; autoUpload?: boolean },
): void {
  const text = message.trim()
  if (!text) return
  const record = recordIssue({
    kind: 'agent_loop',
    appId: meta?.appId,
    appName: meta?.appName,
    message: text,
    tags: ['agent'],
  })
  if (meta?.autoUpload !== false) {
    scheduleAutoUpload(record)
  }
}

export function clearIssueJournal(): void {
  memoryOverlay = null
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.diagnostics.localStorageClear'))
  }
  hostStorageRemove(STORAGE_KEY)
  clearUploadedIssueMarks()
  notify()
}

/** Backup restore: replace the journal with imported rows. */
export function restoreIssueJournal(rows: IssueRecord[]): void {
  persistItems(Array.isArray(rows) ? rows : [])
}

/** Test hook: drop the in-memory overlay without touching storage. */
export function __resetIssueJournalMemoryForTests(): void {
  memoryOverlay = null
}

export function issueJournalCount(): number {
  return readAll().length
}

/** Raw localStorage size; does not JSON.parse the journal. */
export function issueJournalStorageBytes(): number {
  try {
    if (memoryOverlay) return JSON.stringify(memoryOverlay).length
    if (typeof localStorage === 'undefined') return 0
    const raw = hostStorageGet(STORAGE_KEY)
    return raw ? raw.length : 0
  } catch {
    return -1
  }
}
