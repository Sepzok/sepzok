/**
 * Android shell foreground-service keep-alive for Studio Agent / AI streams.
 * No-ops on iOS / web / old APKs missing the bridge. Never throws to callers.
 */
import { reportShellDebug } from './diagnostics/shellDebug.ts'
import { ensureHostPermission } from './hostPermissions.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'
import { readStudioRunLease } from './studioRunLease.ts'

import { TASK_KEEPALIVE_STUDIO_AGENT } from './taskKeepAlive.kinds.assembled.ts'

export type TaskKeepAliveKind = typeof TASK_KEEPALIVE_STUDIO_AGENT | 'ai-stream' | 'light-app'

export type TaskKeepAliveMeta = {
  title?: string
  text?: string
  /** Determinate 0–100 for the shade progress bar. Omit to leave the bar unchanged / hidden. */
  progress?: number
  /** Light-app id so the FGS notification can reopen that app. */
  appId?: string
}

export type TaskKeepAliveHandle = {
  kind: TaskKeepAliveKind
  /** Native lease token once started; null while debouncing or if unsupported. */
  token: string | null
  released: boolean
}

export function clampKeepAliveProgress(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, Math.round(n)))
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string; token?: string }
}

const AI_STREAM_DEBOUNCE_MS = 2000

type Pending = {
  handle: TaskKeepAliveHandle
  meta: TaskKeepAliveMeta
  timer: ReturnType<typeof setTimeout> | null
}

const pendingByHandle = new WeakMap<TaskKeepAliveHandle, Pending>()

/** True when the installed app exposes taskKeepAliveRpc and host token is present. */
export function isTaskKeepAliveBridgeAvailable(): boolean {
  return hasNativeHostRpc('taskKeepAliveRpc')
}

function callRpc(
  method: string,
  body: Record<string, unknown>,
): RpcEnvelope | null {
  if (!isTaskKeepAliveBridgeAvailable()) return null
  try {
    const raw = invokeNativeHostRpc('taskKeepAliveRpc', method, JSON.stringify(body))
    if (raw == null) return null
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') {
      parsed.body = {}
    }
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

let liveNativeLeases = 0
let orphanSweepDone = false
let lastSkipReason = ''

function reportKeepAlive(
  phase:
    | 'keepalive_start'
    | 'keepalive_skip'
    | 'keepalive_stop'
    | 'keepalive_resume',
  kind: TaskKeepAliveKind,
  data: Record<string, unknown> = {},
): void {
  const reason = typeof data.reason === 'string' ? data.reason : ''
  if (
    phase === 'keepalive_skip' &&
    reason
  ) {
    lastSkipReason = reason
  }
  reportShellDebug({
    phase,
    message: reason ? `${kind} ${reason}` : kind,
    data: { kind, ...data },
  })
}

function rpcMetaFields(
  meta: TaskKeepAliveMeta,
  opts?: { allowEmptyText?: boolean },
): Record<string, unknown> {
  const allowEmpty = opts?.allowEmptyText === true
  const fields: Record<string, unknown> = {
    ...(meta.title ? { title: meta.title } : {}),
    ...(meta.appId ? { appId: meta.appId } : {}),
  }
  if (meta.text != null && (allowEmpty || meta.text !== '')) {
    fields.text = meta.text
  }
  if (typeof meta.progress === 'number') {
    fields.progress = clampKeepAliveProgress(meta.progress)
  }
  return fields
}

function startNative(
  kind: TaskKeepAliveKind,
  meta: TaskKeepAliveMeta,
): string | null {
  if (kind === TASK_KEEPALIVE_STUDIO_AGENT && typeof document !== 'undefined' &&
      document.hidden && liveNativeLeases === 0) {
    reportKeepAlive('keepalive_skip', kind, { reason: 'background-await-foreground' })
    return null
  }
  const env = callRpc('start', {
    kind,
    ...rpcMetaFields(meta),
  })
  if (!env?.ok) {
    const reason =
      typeof env?.body.error === 'string' && env.body.error
        ? env.body.error
        : env
          ? `start-failed:${env.status}`
          : 'start-failed'
    reportKeepAlive('keepalive_skip', kind, { reason })
    return null
  }
  const token = typeof env.body.token === 'string' ? env.body.token : ''
  if (!token) {
    reportKeepAlive('keepalive_skip', kind, { reason: 'empty-token' })
    return null
  }
  lastSkipReason = ''
  liveNativeLeases += 1
  reportKeepAlive('keepalive_start', kind, { token })
  return token
}

function stopNative(token: string): void {
  callRpc('stop', { token })
  liveNativeLeases = Math.max(0, liveNativeLeases - 1)
}

/** Native FGS lease count; 0 when bridge missing. */
export function queryTaskKeepAliveCount(): number {
  return queryTaskKeepAliveNativeInfo().count
}

/** Native available() body; used by light-app pocket.keepAlive. */
export function queryTaskKeepAliveNativeInfo(): {
  available: boolean
  count: number
  shortLived: boolean
  persistent: boolean
} {
  const env = callRpc('available', {})
  if (!env?.ok) {
    return { available: false, count: 0, shortLived: false, persistent: false }
  }
  const n = env.body.count
  const shortLived = env.body.shortLived === true
  return {
    available: true,
    count: typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0,
    shortLived,
    persistent: env.body.persistent === true || !shortLived,
  }
}

/** Last native/JS skip reason for a failed start (empty if last start worked). */
export function lastTaskKeepAliveSkipReason(): string {
  return lastSkipReason
}

/** Drop every native lease (document remount lost JS tokens). */
export function releaseAllTaskKeepAlive(): void {
  const env = callRpc('stopAll', {})
  liveNativeLeases = 0
  const stopped = env?.ok ? env.body.stopped : undefined
  reportKeepAlive('keepalive_stop', TASK_KEEPALIVE_STUDIO_AGENT, {
    reason: 'stop-all',
    stopped: typeof stopped === 'number' ? stopped : 0,
  })
}

/**
 * Android 13+ hides the FGS shade item unless POST_NOTIFICATIONS is granted.
 * Call from a user gesture (Studio send) before [acquireTaskKeepAlive].
 * Denied / unsupported still returns; the run must not wait on a second screen.
 */
export async function ensureTaskKeepAliveNotificationPermission(): Promise<void> {
  if (!isTaskKeepAliveBridgeAvailable()) return
  await ensureHostPermission('notifications')
}

/**
 * True only while the native Studio loop is actually running.
 * A durable storage lease, or awaiting_user / done, is not a background task.
 */
function nativeStudioRunHoldsKeepAlive(): boolean {
  const runId = readStudioRunLease()?.nativeRunId?.trim()
  if (!runId || !hasNativeHostRpc('studioAgentRpc')) return false
  try {
    const raw = invokeNativeHostRpc(
      'studioAgentRpc',
      'status',
      JSON.stringify({ runId }),
    )
    if (raw == null) return false
    const parsed = JSON.parse(raw) as RpcEnvelope
    return parsed.ok === true && parsed.body.phase === 'running'
  } catch {
    return false
  }
}

/**
 * If this JS heap has no leases and no native Studio loop is running,
 * drop the native FGS / leftover shade item. A storage lease alone is
 * not enough to keep the ongoing notification.
 *
 * Skip (and allow a later sweep) while this heap or a live native run
 * still owns the FGS.
 */
export function sweepOrphanTaskKeepAlive(): void {
  if (orphanSweepDone) return
  if (!isTaskKeepAliveBridgeAvailable()) {
    orphanSweepDone = true
    return
  }
  if (liveNativeLeases > 0) return
  if (nativeStudioRunHoldsKeepAlive()) {
    reportKeepAlive('keepalive_resume', TASK_KEEPALIVE_STUDIO_AGENT, {
      reason: 'native-run-holds-fgs',
    })
    return
  }
  orphanSweepDone = true
  const count = queryTaskKeepAliveCount()
  releaseAllTaskKeepAlive()
  reportKeepAlive('keepalive_resume', TASK_KEEPALIVE_STUDIO_AGENT, {
    reason: 'orphan-sweep',
    count,
  })
}

function updateNative(token: string, meta: TaskKeepAliveMeta): void {
  callRpc('update', {
    token,
    ...rpcMetaFields(meta, { allowEmptyText: true }),
  })
}

/**
 * Begin a keep-alive lease.
 * - studio agent keep-alive starts immediately when bridge available.
 * - `ai-stream`: defaults to 2s debounce (short streams never raise FGS).
 */
export function acquireTaskKeepAlive(
  kind: TaskKeepAliveKind,
  meta: TaskKeepAliveMeta = {},
  options?: { debounceMs?: number },
): TaskKeepAliveHandle {
  const handle: TaskKeepAliveHandle = {
    kind,
    token: null,
    released: false,
  }
  const debounceMs =
    options?.debounceMs ??
    (kind === 'ai-stream' ? AI_STREAM_DEBOUNCE_MS : 0)

  if (!isTaskKeepAliveBridgeAvailable()) {
    lastSkipReason = 'no-bridge'
    reportKeepAlive('keepalive_skip', kind, { reason: 'no-bridge' })
    return handle
  }

  if (debounceMs <= 0) {
    handle.token = startNative(kind, meta)
    return handle
  }

  const pending: Pending = { handle, meta: { ...meta }, timer: null }
  pendingByHandle.set(handle, pending)
  pending.timer = setTimeout(() => {
    pending.timer = null
    if (handle.released) return
    handle.token = startNative(kind, pending.meta)
  }, debounceMs)

  return handle
}

export function updateTaskKeepAlive(
  handle: TaskKeepAliveHandle | null | undefined,
  meta: TaskKeepAliveMeta,
): void {
  if (!handle || handle.released) return
  const pending = pendingByHandle.get(handle)
  if (pending?.timer != null) {
    pending.meta = { ...pending.meta, ...meta }
    return
  }
  if (handle.token) {
    updateNative(handle.token, meta)
  }
}

/** Move a live Studio lease to the next run. Prior send/follow finally
 * handlers still own the old handle, so invalidate it without stopping FGS. */
export function transferStudioKeepAlive(
  current: TaskKeepAliveHandle | null,
): TaskKeepAliveHandle | undefined {
  if (!current?.token || current.released || current.kind !== TASK_KEEPALIVE_STUDIO_AGENT) {
    return undefined
  }
  const next = { ...current }
  current.token = null
  current.released = true
  pendingByHandle.delete(current)
  return next
}

export function releaseTaskKeepAlive(
  handle: TaskKeepAliveHandle | null | undefined,
): void {
  if (!handle || handle.released) return
  handle.released = true
  const pending = pendingByHandle.get(handle)
  if (pending?.timer != null) {
    clearTimeout(pending.timer)
    pending.timer = null
  }
  pendingByHandle.delete(handle)
  const token = handle.token
  handle.token = null
  if (token) {
    stopNative(token)
  }
  reportKeepAlive('keepalive_stop', handle.kind, {
    hadToken: Boolean(token),
    ...(token ? { token } : {}),
  })
}

/**
 * Process survived but FGS may have timed out. Re-acquire if native count is 0.
 * Returns the same handle when still valid.
 */
export function syncTaskKeepAliveOnForeground(
  handle: TaskKeepAliveHandle | null | undefined,
  meta: TaskKeepAliveMeta = {},
): TaskKeepAliveHandle | null {
  if (!handle || handle.released) return handle ?? null
  if (!isTaskKeepAliveBridgeAvailable()) return handle
  const count = queryTaskKeepAliveCount()
  if (count > 0 && handle.token) return handle
  const hadToken = Boolean(handle.token)
  releaseTaskKeepAlive(handle)
  const next = acquireTaskKeepAlive(handle.kind, meta, { debounceMs: 0 })
  reportKeepAlive('keepalive_resume', handle.kind, {
    reason: 'reacquire',
    hadToken,
    nextToken: next.token,
  })
  return next
}

/** Default debounce for AI streams (exported for tests). */
export const TASK_KEEPALIVE_AI_STREAM_DEBOUNCE_MS = AI_STREAM_DEBOUNCE_MS

/** Test-only: reset document-level sweep / lease counters. */
export function resetTaskKeepAliveDocumentStateForTests(): void {
  liveNativeLeases = 0
  orphanSweepDone = false
  lastSkipReason = ''
}
