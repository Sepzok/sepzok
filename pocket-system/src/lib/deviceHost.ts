import { isBridgeSource } from './bridgeChannel.ts'
import { t } from './i18n/runtime.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

export type DeviceOk = { ok: boolean; reason?: string; idle?: boolean }

export interface DeviceCapabilities {
  vibrate: boolean
  wakeLock: boolean
  fullscreen: boolean
}

export type DeviceBridgeMethod =
  | 'getCapabilities'
  | 'vibrate'
  | 'keepAwake'
  | 'releaseAwake'

export interface DeviceBridgeRequest {
  source: 'sepzok-device'
  type: 'request'
  id: number
  method: DeviceBridgeMethod
  params?: Record<string, unknown>
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

let webWake: WakeLockSentinel | null = null
/** Light-app keepAwake holders on the web path (not including host/studio). */
let webAppCount = 0
/** Studio / host hold; survives light-app `releaseAll`. */
let hostWakeHeld = false

export function hasNativeDeviceBridge(): boolean {
  return hasNativeHostRpc('deviceRpc')
}

function nativeDeviceRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('deviceRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.device.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.device.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.device.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  return parsed
}

function asOk(env: RpcEnvelope): DeviceOk {
  if (!env.ok) {
    return {
      ok: false,
      reason: env.body.error || t('errors.device.failedHttp', { status: env.status }),
    }
  }
  return {
    ok: env.body.ok !== false,
    ...(typeof env.body.reason === 'string' ? { reason: env.body.reason } : {}),
    ...(env.body.idle === true ? { idle: true } : {}),
  }
}

function hostFullscreen(): boolean {
  if (typeof document === 'undefined') return false
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void
  }
  return !!(el.requestFullscreen || el.webkitRequestFullscreen)
}

export function getDeviceCapabilities(): DeviceCapabilities {
  if (hasNativeDeviceBridge()) {
    const env = nativeDeviceRpc('available')
    if (!env.ok) {
      return { vibrate: false, wakeLock: false, fullscreen: hostFullscreen() }
    }
    return {
      vibrate: env.body.vibrate !== false,
      wakeLock: env.body.wakeLock !== false,
      fullscreen: hostFullscreen(),
    }
  }
  return {
    vibrate:
      typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
    wakeLock: !!(
      typeof navigator !== 'undefined' &&
      navigator.wakeLock &&
      typeof navigator.wakeLock.request === 'function'
    ),
    fullscreen: hostFullscreen(),
  }
}

function parsePattern(raw: unknown): number | number[] {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.floor(raw))
  }
  if (Array.isArray(raw)) {
    return raw
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      .map((n) => Math.max(0, Math.floor(n)))
  }
  return 16
}

export function vibrateDevice(pattern: unknown): DeviceOk {
  const p = parsePattern(pattern)
  if (hasNativeDeviceBridge()) {
    return asOk(
      nativeDeviceRpc('vibrate', {
        pattern: Array.isArray(p) ? p : [p],
      }),
    )
  }
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return { ok: false, reason: 'unsupported' }
    }
    const ok = navigator.vibrate(p)
    return { ok: !!ok }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

function webWakeUnsupported(): boolean {
  return (
    typeof navigator === 'undefined' ||
    !navigator.wakeLock ||
    typeof navigator.wakeLock.request !== 'function'
  )
}

async function requestWebWake(): Promise<DeviceOk> {
  if (webWake) return { ok: true }
  if (webWakeUnsupported()) {
    return { ok: false, reason: 'unsupported' }
  }
  try {
    const lock = await navigator.wakeLock.request('screen')
    webWake = lock
    lock.addEventListener('release', () => {
      if (webWake === lock) {
        webWake = null
        webAppCount = 0
        hostWakeHeld = false
      }
    })
    return { ok: true }
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) }
  }
}

function dropWebWakeIfIdle(): void {
  if (webAppCount > 0 || hostWakeHeld) return
  const w = webWake
  webWake = null
  if (!w) return
  try {
    void w.release()
  } catch {
    /* ignore */
  }
}

export async function keepDeviceAwake(): Promise<DeviceOk> {
  if (hasNativeDeviceBridge()) {
    return asOk(nativeDeviceRpc('keepAwake'))
  }
  const result = await requestWebWake()
  if (!result.ok) return result
  webAppCount += 1
  return { ok: true }
}

export async function releaseDeviceAwake(): Promise<DeviceOk> {
  if (hasNativeDeviceBridge()) {
    return asOk(nativeDeviceRpc('releaseAwake'))
  }
  if (webAppCount > 0) webAppCount -= 1
  if (webAppCount > 0 || hostWakeHeld) return { ok: true }
  if (!webWake) return { ok: true, idle: true }
  const w = webWake
  webWake = null
  try {
    await w.release()
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

/**
 * Studio / host keep-awake. Idempotent. Failure does not throw.
 * Survives light-app `releaseAllDeviceWake` (preview iframe remount).
 */
export async function acquireHostDeviceWake(): Promise<DeviceOk> {
  if (hostWakeHeld) return { ok: true }
  try {
    if (hasNativeDeviceBridge()) {
      const result = asOk(nativeDeviceRpc('keepAwake'))
      if (result.ok) hostWakeHeld = true
      return result
    }
    const result = await requestWebWake()
    if (result.ok) hostWakeHeld = true
    return result
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
    }
  }
}

/** Drop the Studio / host hold only. No-op if not held. */
export function releaseHostDeviceWake(): void {
  if (!hostWakeHeld) return
  hostWakeHeld = false
  if (hasNativeDeviceBridge()) {
    try {
      nativeDeviceRpc('releaseAwake')
    } catch {
      /* leaving Studio should not throw */
    }
    return
  }
  dropWebWakeIfIdle()
}

export function isHostDeviceWakeHeld(): boolean {
  return hostWakeHeld
}

/** Test helper — reset module wake state between cases. */
export function resetDeviceWakeForTests(): void {
  hostWakeHeld = false
  webAppCount = 0
  webWake = null
}

/** Drop light-app wake locks when the preview iframe closes. Keep host/studio hold. */
export function releaseAllDeviceWake(): void {
  if (hasNativeDeviceBridge()) {
    try {
      nativeDeviceRpc('releaseAll')
    } catch {
      /* leaving the app should not throw */
    }
    if (hostWakeHeld) {
      try {
        const result = asOk(nativeDeviceRpc('keepAwake'))
        if (!result.ok) hostWakeHeld = false
      } catch {
        hostWakeHeld = false
      }
    }
    return
  }
  webAppCount = 0
  if (hostWakeHeld && webWake) return
  dropWebWakeIfIdle()
}

export function isDeviceBridgeRequest(data: unknown): data is DeviceBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as DeviceBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzok-device') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleDeviceBridgeRequest(
  req: DeviceBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'getCapabilities':
      return getDeviceCapabilities()
    case 'vibrate':
      return vibrateDevice(req.params?.pattern)
    case 'keepAwake':
      return keepDeviceAwake()
    case 'releaseAwake':
      return releaseDeviceAwake()
    default:
      return { ok: false, reason: `unknown:${String((req as DeviceBridgeRequest).method)}` }
  }
}
