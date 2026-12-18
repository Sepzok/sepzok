import { isAndroidShell } from '../a2hs'
import {
  callPluginByRole,
  requireHostBridgeToken as requireNativeHostToken,
} from '../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../bridgeChannel.ts'
import { t } from '../i18n/runtime.ts'
import { markFreshStartAfterUpdate } from '../lastSession.ts'
import type {
  ShellLocalVersion,
  AppUpdateCheckResult,
  AppUpdateNativeEvent,
  AppUpdatePhase,
} from './types.ts'
import type { AppUpdatePromptReason } from './policy.ts'
import { AppUpdateError } from './types.ts'

type NativeListener = (event: AppUpdateNativeEvent) => void

const nativeListeners = new Set<NativeListener>()
let nativeHookInstalled = false

function installNativeEventHook(): void {
  if (nativeHookInstalled || typeof window === 'undefined') return
  nativeHookInstalled = true
  addHostCustomEventListener('sepzok-app-update-native', ((ev: Event) => {
    const detail = (ev as CustomEvent<AppUpdateNativeEvent>).detail
    if (!detail || typeof detail !== 'object' || !('event' in detail)) return
    if (detail.phase === 'installing') markFreshStartAfterUpdate()
    for (const listener of nativeListeners) {
      try {
        listener(detail)
      } catch (err) {
        console.error('[appUpdate] native event listener failed', err)
      }
    }
  }) as EventListener)
}

export function subscribeAppUpdateEvents(listener: NativeListener): () => void {
  installNativeEventHook()
  nativeListeners.add(listener)
  return () => {
    nativeListeners.delete(listener)
  }
}

export interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string; code?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new AppUpdateError( t('errors.appUpdate.missingHostBridgeToken'), 403, 'missing_host_token', ),
  )
}

/** Local installed-version reads. Open trees have this role; the update role is commercial-only. */
const APP_VERSION_ROLE = 'app-version'
const APP_UPDATE_ROLE = 'app-update'

export function androidAppUpdateRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  return androidRoleRpc(APP_UPDATE_ROLE, method, body)
}

function androidRoleRpc(
  role: string,
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const bridge = window.SepzokAndroid
  if (!bridge || typeof bridge.pluginCall !== 'function') {
    throw new AppUpdateError(
      t('errors.appUpdate.bridgeUnavailable'),
      501,
      'bridge_unavailable',
    )
  }
  requireHostBridgeToken()
  const raw = callPluginByRole(role, method, JSON.stringify(body))
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new AppUpdateError(t('errors.appUpdate.bridgeInvalidJson'), 502)
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new AppUpdateError(t('errors.appUpdate.bridgeInvalidEnvelope'), 502)
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

export function throwIfFailed(env: RpcEnvelope): Record<string, unknown> {
  if (!env.ok) {
    throw new AppUpdateError(
      env.body.error || t('errors.appUpdate.failedHttp', { status: env.status }),
      env.status,
      typeof env.body.code === 'string' ? env.body.code : undefined,
    )
  }
  return env.body
}

function requireVersionCode(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    throw new AppUpdateError(t('errors.appUpdate.invalidVersionCode'), 502, 'invalid_version_code')
  }
  return v
}

function asPhase(v: unknown): AppUpdatePhase {
  const s = typeof v === 'string' ? v : 'idle'
  return s as AppUpdatePhase
}

function asRollout(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) {
    return undefined
  }
  return v
}

function asMinVersionCode(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return undefined
  return v
}

function asRevoked(v: unknown): number[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: number[] = []
  for (const item of v) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 1) {
      return undefined
    }
    out.push(item)
  }
  return out
}

function asUpdateReason(
  v: unknown,
): Exclude<AppUpdatePromptReason, 'none'> | undefined {
  if (v === 'newer' || v === 'minVersion' || v === 'revoked') return v
  return undefined
}

export function hasAppUpdateBridge(): boolean {
  return (
    isAndroidShell() &&
    typeof window !== 'undefined' &&
    typeof window.SepzokAndroid?.pluginCall === 'function'
  )
}

export async function getLocalShellVersion(): Promise<ShellLocalVersion> {
  const body = throwIfFailed(androidRoleRpc(APP_VERSION_ROLE, 'getLocalVersion'))
  return {
    versionCode: requireVersionCode(body.versionCode),
    versionName: typeof body.versionName === 'string' ? body.versionName : '',
    packageName: typeof body.packageName === 'string' ? body.packageName : '',
    defaultManifestUrl:
      typeof body.defaultManifestUrl === 'string' ? body.defaultManifestUrl : '',
    canRequestPackageInstalls: body.canRequestPackageInstalls === true,
    adsOmitted: body.adsOmitted === true,
  }
}

export async function checkAppUpdate(
  manifestUrl: string,
): Promise<AppUpdateCheckResult> {
  const body = throwIfFailed(
    androidAppUpdateRpc('check', { manifestUrl: manifestUrl.trim() }),
  )
  const result: AppUpdateCheckResult = {
    updateAvailable: body.updateAvailable === true,
    localVersionCode: requireVersionCode(body.localVersionCode),
    versionCode: requireVersionCode(body.versionCode),
    versionName: typeof body.versionName === 'string' ? body.versionName : '',
    apkUrl: typeof body.apkUrl === 'string' ? body.apkUrl : '',
    sha256: typeof body.sha256 === 'string' ? body.sha256 : '',
    force: body.force === true,
    notes: typeof body.notes === 'string' ? body.notes : '',
    publishedAt: typeof body.publishedAt === 'string' ? body.publishedAt : '',
    phase: asPhase(body.phase),
  }
  const rollout = asRollout(body.rollout)
  if (rollout != null) result.rollout = rollout
  const minVersionCode = asMinVersionCode(body.minVersionCode)
  if (minVersionCode != null) result.minVersionCode = minVersionCode
  const revoked = asRevoked(body.revoked)
  if (revoked) result.revoked = revoked
  if (body.updateRequired === true) result.updateRequired = true
  const updateReason = asUpdateReason(body.updateReason)
  if (updateReason) result.updateReason = updateReason
  return result
}

export async function downloadAndInstallAppUpdate(
  manifestUrl: string,
): Promise<{ started: boolean; phase: AppUpdatePhase }> {
  const body = throwIfFailed(
    androidAppUpdateRpc('downloadAndInstall', {
      manifestUrl: manifestUrl.trim(),
    }),
  )
  return {
    started: body.started === true,
    phase: asPhase(body.phase),
  }
}

export async function getAppUpdateStatus(): Promise<Record<string, unknown>> {
  return throwIfFailed(androidAppUpdateRpc('getStatus'))
}

export async function cancelAppUpdate(): Promise<void> {
  throwIfFailed(androidAppUpdateRpc('cancel'))
}

export async function requestShellInstallPermission(): Promise<{
  opened: boolean
  canRequestPackageInstalls: boolean
}> {
  const body = throwIfFailed(androidAppUpdateRpc('requestInstallPermission'))
  return {
    opened: body.opened === true,
    canRequestPackageInstalls: body.canRequestPackageInstalls === true,
  }
}
