import type { ScopeCacheScope } from './types.ts'

const APP_ID_PREFIX = {
  peer: 'linked:',
  cloud: 'cloud:',
} as const

/** Normalize peer origin / cloud id for keys. */
export function normalizePeerId(peerId: string): string {
  return peerId.trim().replace(/\/+$/, '')
}

export function scopeCacheKey(
  scope: ScopeCacheScope,
  peerId: string,
  packageKey: string,
  providerId?: string | null,
): string {
  const id = normalizePeerId(peerId)
  const pk = packageKey.trim()
  const provider = String(providerId || '').trim()
  if (scope === 'cloud' && provider) {
    return `${scope}|${provider}|${id}|${pk}`
  }
  return `${scope}|${id}|${pk}`
}

/** Stable PocketApp.id for Run path (not in local listApps). */
export function scopeCacheAppId(
  scope: ScopeCacheScope,
  peerId: string,
  packageKey: string,
  providerId?: string | null,
): string {
  const prefix = APP_ID_PREFIX[scope]
  const id = normalizePeerId(peerId)
  const pk = packageKey.trim()
  const provider = String(providerId || '').trim()
  // Encode so getApp / openRun can parse without colliding with real uuids.
  if (scope === 'cloud' && provider) {
    return `${prefix}${encodeURIComponent(provider)}:${encodeURIComponent(id)}:${encodeURIComponent(pk)}`
  }
  return `${prefix}${encodeURIComponent(id)}:${encodeURIComponent(pk)}`
}

export function isScopeCacheAppId(appId: string): boolean {
  return appId.startsWith('linked:') || appId.startsWith('cloud:')
}

export function parseScopeCacheAppId(appId: string): {
  scope: ScopeCacheScope
  peerId: string
  packageKey: string
  providerId?: string
} | null {
  if (appId.startsWith('linked:')) {
    const rest = appId.slice('linked:'.length)
    const i = rest.lastIndexOf(':')
    if (i <= 0) return null
    try {
      return {
        scope: 'peer',
        peerId: decodeURIComponent(rest.slice(0, i)),
        packageKey: decodeURIComponent(rest.slice(i + 1)),
      }
    } catch {
      return null
    }
  }
  if (appId.startsWith('cloud:')) {
    const rest = appId.slice('cloud:'.length)
    const parts = rest.split(':')
    try {
      if (parts.length === 3) {
        return {
          scope: 'cloud',
          providerId: decodeURIComponent(parts[0]),
          peerId: decodeURIComponent(parts[1]),
          packageKey: decodeURIComponent(parts[2]),
        }
      }
      if (parts.length === 2) {
        return {
          scope: 'cloud',
          peerId: decodeURIComponent(parts[0]),
          packageKey: decodeURIComponent(parts[1]),
        }
      }
      return null
    } catch {
      return null
    }
  }
  return null
}
