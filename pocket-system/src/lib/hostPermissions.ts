import { isIosShell } from './a2hs.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

export type HostPermissionGroup =
  | 'notifications'
  | 'camera'
  | 'microphone'
  | 'location'
  | 'nearby_wifi'
  | 'bluetooth'
  | 'media_images'
  | 'media_video'
  | 'activity'

export const HOST_PERMISSION_GROUPS: HostPermissionGroup[] = [
  'notifications',
  'camera',
  'microphone',
  'location',
  'nearby_wifi',
  'bluetooth',
  'media_images',
  'media_video',
  'activity',
]

export type HostPermissionStatus = 'granted' | 'prompt' | 'denied' | 'unsupported'

function parseEnvelope(raw: string): {
  ok: boolean
  status: number
  body: Record<string, unknown>
} {
  try {
    const o = JSON.parse(raw) as {
      ok?: boolean
      status?: number
      body?: Record<string, unknown>
    }
    return {
      ok: Boolean(o.ok),
      status: typeof o.status === 'number' ? o.status : 0,
      body: o.body && typeof o.body === 'object' ? o.body : {},
    }
  } catch {
    return { ok: false, status: 0, body: {} }
  }
}

function hasPermissionRpc(): boolean {
  return hasNativeHostRpc('permissionRpc')
}

/** True when this install can request an OS permission group. */
export function canUseHostPermissions(): boolean {
  return hasPermissionRpc()
}

function hasIosOpenSettings(): boolean {
  return (
    typeof window !== 'undefined' &&
    isIosShell() &&
    typeof window.SepzokIos?.openAppSettings === 'function' &&
    typeof window.__sepzokHostBridgeToken === 'string' &&
    window.__sepzokHostBridgeToken.length > 0
  )
}

/** True when the installed app can open its system permission page. */
export function canOpenHostAppSettings(): boolean {
  return hasPermissionRpc() || hasIosOpenSettings()
}

/** Expose host permission helpers for light-app examples (`window.*`). */
export function installHostPermissionGlobals(): void {
  if (typeof window === 'undefined') return
  window.requestHostPermission = requestHostPermission
  window.openHostAppSettings = openHostAppSettings
}

/**
 * Open the OS app-details / Settings page so the user can enable microphone
 * (or other groups) after a permanent deny. Returns false if the bridge is missing.
 */
export function openHostAppSettings(): boolean {
  if (hasPermissionRpc()) {
    const raw = invokeNativeHostRpc('permissionRpc', 'openSettings', '{}')
    if (raw == null) return false
    return parseEnvelope(raw).ok
  }
  if (hasIosOpenSettings()) {
    const token = window.__sepzokHostBridgeToken!
    const env = parseEnvelope(window.SepzokIos!.openAppSettings!(token))
    return env.ok
  }
  return false
}

export function getHostPermissionStatus(
  group?: HostPermissionGroup,
): HostPermissionStatus {
  if (!hasPermissionRpc()) return 'unsupported'
  const body = group ? JSON.stringify({ group }) : '{}'
  const raw = invokeNativeHostRpc('permissionRpc', 'status', body)
  if (raw == null) return 'unsupported'
  const env = parseEnvelope(raw)
  if (!env.ok) return 'unsupported'
  if (group) {
    const s = env.body.status
    return s === 'granted' ? 'granted' : 'prompt'
  }
  return 'prompt'
}

const HOST_PERMISSION_EVENTS = [
  'sepzok-host-permission',
  'pocket-host-permission',
] as const

/**
 * If this group is not granted, show the OS prompt. Does not throw.
 * Missing bridge → `unsupported`. Already granted → no dialog.
 */
export async function ensureHostPermission(
  group: HostPermissionGroup,
): Promise<HostPermissionStatus> {
  if (!canUseHostPermissions()) return 'unsupported'
  return requestHostPermission(group)
}

/**
 * Request an OS permission group via the Android shell.
 * Resolves when `sepzok-host-permission` fires (or immediately if already granted).
 */
export function requestHostPermission(
  group: HostPermissionGroup,
  timeoutMs = 120_000,
): Promise<HostPermissionStatus> {
  if (!hasPermissionRpc()) return Promise.resolve('unsupported')

  const current = getHostPermissionStatus(group)
  if (current === 'granted') return Promise.resolve('granted')

  return new Promise((resolve) => {
    let settled = false
    const finish = (status: HostPermissionStatus) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      for (const name of HOST_PERMISSION_EVENTS) {
        window.removeEventListener(name, onEvent)
      }
      resolve(status)
    }

    const onEvent = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as
        | { group?: string; granted?: boolean; result?: string }
        | undefined
      if (!detail || detail.group !== group) return
      if (detail.granted || detail.result === 'granted') {
        finish('granted')
        return
      }
      finish(detail.result === 'denied' ? 'denied' : 'prompt')
    }

    const timer = window.setTimeout(() => {
      finish(getHostPermissionStatus(group))
    }, timeoutMs)

    for (const name of HOST_PERMISSION_EVENTS) {
      window.addEventListener(name, onEvent)
    }
    const raw = invokeNativeHostRpc(
      'permissionRpc',
      'request',
      JSON.stringify({ group }),
    )
    const env = raw ? parseEnvelope(raw) : { ok: false, status: 0, body: {} }
    if (!env.ok) {
      finish('unsupported')
      return
    }
    // Already granted path may emit synchronously from native before listener —
    // re-check after a tick.
    window.setTimeout(() => {
      if (!settled && getHostPermissionStatus(group) === 'granted') {
        finish('granted')
      }
    }, 0)
  })
}

declare global {
  interface Window {
    requestHostPermission?: typeof requestHostPermission
    openHostAppSettings?: typeof openHostAppSettings
  }
}
