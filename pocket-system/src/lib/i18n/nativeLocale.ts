import { isAndroidShell, isIosShell } from '../a2hs.ts'
import { requireHostBridgeToken as requireNativeHostToken } from '../nativeHostBridge.ts'
import type { Locale } from './types.ts'

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error( 'Missing host bridge token (window.__sepzokHostBridgeToken).', ),
  )
}

export function hasNativeLocaleBridge(): boolean {
  if (typeof window === 'undefined') return false
  if (isAndroidShell() && typeof window.SepzokAndroid?.localeRpc === 'function') {
    return true
  }
  if (isIosShell() && typeof window.SepzokIos?.localeRpc === 'function') {
    return true
  }
  return false
}

function nativeLocaleRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  // Must call as bridge.localeRpc(...) — extracted fn breaks Android WebView.
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  let raw: string
  if (android && typeof android.localeRpc === 'function') {
    raw = android.localeRpc(
      requireHostBridgeToken(),
      method,
      JSON.stringify(body),
    )
  } else if (ios && typeof ios.localeRpc === 'function') {
    raw = ios.localeRpc(requireHostBridgeToken(), method, JSON.stringify(body))
  } else {
    throw new Error('Native localeRpc unavailable')
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error('localeRpc returned invalid JSON')
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error('localeRpc returned invalid envelope')
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

/** Best-effort sync; no-op when bridge missing (desktop / old shell). */
export function syncNativeLocale(locale: Locale): void {
  if (!hasNativeLocaleBridge()) return
  const env = nativeLocaleRpc('set', { locale })
  if (!env.ok) {
    throw new Error(
      env.body.error || `Failed to set native locale (HTTP ${env.status})`,
    )
  }
}
