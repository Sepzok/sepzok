import { recordIssue } from '../diagnostics/issueJournal.ts'
import { redactText } from '../diagnostics/redact.ts'
import {
  hasNativeSecureStore,
  peekHostBridgeToken,
} from '../durableStore/nativeRpc.ts'
import {
  getLocalShellVersion,
  hasAppUpdateBridge,
} from '../appUpdate/transport.ts'
import {
  getCloudRefreshToken,
  getCloudSessionToken,
  loadCloudUiPrefs,
} from './prefs.ts'
import { hostStorageGet } from '../hostStorage.ts'
import {
  canAutoUploadDiagnostics,
  getServiceProfile,
  hasLegalAccepted,
  resolveServiceApiBase,
} from './serviceProfile.ts'

function envOf(key: string): string {
  try {
    const env = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env
    const v = env?.[key]
    return typeof v === 'string' ? v.trim() : ''
  } catch {
    return ''
  }
}

function getApiBase(): string | null {
  // Prefer active service profile base; fall back to baked for pre-profile builds.
  const resolved = resolveServiceApiBase()
  if (resolved) return resolved
  const base = envOf('VITE_CLOUD_API_BASE')
  if (!base) return null
  return base.replace(/\/$/, '')
}

function getProvider(): string {
  const p = envOf('VITE_CLOUD_PROVIDER')
  if (p === 'supabase' || p === 'selfhosted' || p === 'cloudbase') return p
  return ''
}

export type LoginDebugPhase =
  | 'sdk_init'
  | 'sign_in'
  | 'token_extract'
  | 'fetch_me'
  | 'ui'
  | 'network'
  | 'session'
  | 'refresh'
  | 'boot'
  | 'store'
  | 'unknown'

/** Booleans / counts only — never token strings. */
export type SessionDebugSnapshot = {
  nativeReady: boolean
  hasHostBridge: boolean
  lsSession: boolean
  lsRefresh: boolean
  lsAccount: boolean
  lsEnabled: boolean | null
  backendCount: number
  hasSession: boolean
  hasRefresh: boolean
  enabled: boolean
  profile: string
  legal: boolean
}

export type LoginDebugEventInput = {
  phase: LoginDebugPhase
  code?: string
  message?: string
  status?: number
  attemptId?: string
  reason?: string
  snapshot?: SessionDebugSnapshot
  frames?: string
}

function newAttemptId(): string {
  return `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

let lastAttemptId = newAttemptId()

/** Stable id for one login try (UI + provider share). */
export function beginLoginDebugAttempt(): string {
  lastAttemptId = newAttemptId()
  return lastAttemptId
}

export function currentLoginDebugAttemptId(): string {
  return lastAttemptId
}

function apiHostOnly(base: string | null): string {
  if (!base) return ''
  try {
    return new URL(base).host
  } catch {
    return base.replace(/^https?:\/\//, '').split('/')[0] || ''
  }
}

function lsHas(key: string): boolean {
  try {
    return Boolean(hostStorageGet(key))
  } catch {
    return false
  }
}

function lsEnabledFlag(): boolean | null {
  try {
    const raw = hostStorageGet('sepzok.cloud.prefs.v1')
    if (!raw) return null
    return (JSON.parse(raw) as { enabled?: unknown }).enabled === true
  } catch {
    return null
  }
}

function backendSessionCount(): number {
  try {
    const raw = hostStorageGet('sepzok.cloud.backendSessions.v1')
    if (!raw) return 0
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return 0
    return Object.keys(parsed).length
  } catch {
    return -1
  }
}

export function collectSessionDebugSnapshot(): SessionDebugSnapshot {
  let hasSession = false
  let hasRefresh = false
  let enabled = false
  let profile = 'unknown'
  let legal = false
  try {
    hasSession = Boolean(getCloudSessionToken())
  } catch {
    /* native store may throw */
  }
  try {
    hasRefresh = Boolean(getCloudRefreshToken())
  } catch {
    /* native store may throw */
  }
  try {
    enabled = loadCloudUiPrefs().enabled === true
  } catch {
    /* ignore */
  }
  try {
    profile = getServiceProfile()
    legal = hasLegalAccepted()
  } catch {
    /* ignore */
  }
  return {
    nativeReady: hasNativeSecureStore(),
    hasHostBridge: Boolean(peekHostBridgeToken()),
    lsSession: lsHas('sepzok.cloud.sessionToken'),
    lsRefresh: lsHas('sepzok.cloud.refreshToken'),
    lsAccount: lsHas('sepzok.cloud.account.v1'),
    lsEnabled: lsEnabledFlag(),
    backendCount: backendSessionCount(),
    hasSession,
    hasRefresh,
    enabled,
    profile,
    legal,
  }
}

function callerFrames(): string {
  try {
    const stack = new Error('session-debug').stack || ''
    return stack
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(3, 8)
      .join(' ← ')
      .slice(0, 400)
  } catch {
    return ''
  }
}

let sessionDebugBusy = false

/** Session lifecycle breadcrumb. Never logs token values. */
export function reportSessionDebug(input: {
  phase: Extract<LoginDebugPhase, 'session' | 'refresh' | 'boot' | 'store'>
  code?: string
  message?: string
  status?: number
  reason?: string
  snapshot?: SessionDebugSnapshot
}): void {
  if (sessionDebugBusy) return
  sessionDebugBusy = true
  try {
    // Reading a snapshot can queue another storage failure after sessionDebugBusy resets.
    const snapshot = input.snapshot ??
      (input.phase === 'store' ? undefined : collectSessionDebugSnapshot())
    const reason = redactText(String(input.reason || '')).slice(0, 200)
    reportLoginDebug({
      phase: input.phase,
      code: input.code,
      message: input.message || reason || input.code,
      status: input.status,
      reason,
      snapshot,
      frames: callerFrames(),
    })
    try {
      console.info(
        '[pocket-session]',
        input.phase,
        input.code || '',
        reason,
        snapshot,
      )
    } catch {
      /* ignore */
    }
  } finally {
    sessionDebugBusy = false
  }
}

export function reportSessionBootDebug(): void {
  const snapshot = collectSessionDebugSnapshot()
  reportSessionDebug({
    phase: 'boot',
    code: snapshot.hasSession ? undefined : 'boot_unsigned',
    reason: snapshot.hasSession ? 'boot_signed' : 'boot_unsigned',
    snapshot,
  })
}

/** Failures only — start/ok breadcrumbs must not hit the intake channel. */
export function shouldUploadLoginDebug(input: LoginDebugEventInput): boolean {
  if (String(input.code || '').trim()) return true
  return typeof input.status === 'number' && input.status >= 400
}

/**
 * Record login failure breadcrumbs locally and (best-effort) upload online.
 * Never includes password / tokens. Fire-and-forget — does not block login UX.
 */
export function reportLoginDebug(input: LoginDebugEventInput): void {
  const attemptId = input.attemptId || lastAttemptId
  const message = redactText(String(input.message || '')).slice(0, 500)
  const code = redactText(String(input.code || '')).slice(0, 120)
  const phase = input.phase || 'unknown'
  const origin =
    typeof location !== 'undefined' && location.origin ? location.origin : ''
  const userAgent =
    typeof navigator !== 'undefined' && navigator.userAgent
      ? navigator.userAgent.slice(0, 500)
      : ''
  const provider = getProvider()
  const apiBase = getApiBase()
  const apiHost = apiHostOnly(apiBase)

  const reason = redactText(String(input.reason || '')).slice(0, 200)
  const summary = [phase, code, reason || message].filter(Boolean).join(': ').slice(0, 2000)
  try {
    recordIssue({
      kind: 'cloud',
      level: shouldUploadLoginDebug(input) ? 'error' : 'debug',
      message: summary || `cloud_login ${phase}`,
      tags: ['cloud_login', phase],
      formatted: JSON.stringify({
        phase,
        code: code || undefined,
        message: message || undefined,
        reason: reason || undefined,
        status: input.status,
        origin,
        provider,
        apiHost,
        attemptId,
        snapshot: input.snapshot,
        frames: input.frames || undefined,
      }),
    })
  } catch {
    /* localStorage may be unavailable */
  }

  if (!shouldUploadLoginDebug(input) || !apiBase || !canAutoUploadDiagnostics()) {
    return
  }

  void (async () => {
    let shellVersion = ''
    try {
      if (hasAppUpdateBridge()) {
        const v = await getLocalShellVersion()
        if (v.versionName || v.versionCode) {
          shellVersion = `${v.versionName || '?'}(${v.versionCode || 0})`
        }
      }
    } catch {
      /* ignore */
    }

    const body = {
      phase,
      code: code || undefined,
      message: message || undefined,
      reason: reason || undefined,
      status: typeof input.status === 'number' ? input.status : undefined,
      origin: origin || undefined,
      userAgent: userAgent || undefined,
      shellVersion: shellVersion || undefined,
      provider,
      apiHost: apiHost || undefined,
      attemptId,
      snapshot: input.snapshot,
      frames: input.frames || undefined,
      ts: Date.now(),
    }

    try {
      await fetch(`${apiBase}/v1/diagnostics/login-debug`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
      })
    } catch {
      /* offline / CORS — local journal already kept */
    }
  })()
}
