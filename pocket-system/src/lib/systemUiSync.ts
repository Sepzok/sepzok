import { isAndroidShell, isIosShell } from './a2hs.ts'
import { requireHostBridgeToken as requireNativeHostToken } from './nativeHostBridge.ts'
import { t } from './i18n/runtime.ts'

export type SystemUiColorScheme = 'light' | 'dark'

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.statusBar.missingHostBridgeToken')),
  )
}

export function hasNativeSystemUiBridge(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (isAndroidShell() && typeof window.SepzokAndroid?.systemUiRpc === 'function') {
      return true
    }
    if (isIosShell() && typeof window.SepzokIos?.systemUiRpc === 'function') {
      return true
    }
  } catch {
    return false
  }
  return false
}

function parseRpcEnvelope(raw: string): RpcEnvelope {
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.statusBar.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.statusBar.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function nativeSystemUiRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  if (isAndroidShell()) {
    const bridge = window.SepzokAndroid
    if (!bridge?.systemUiRpc) {
      throw new Error(t('errors.statusBar.bridgeUnavailable'))
    }
    return parseRpcEnvelope(
      bridge.systemUiRpc(
        requireHostBridgeToken(),
        method,
        JSON.stringify(body),
      ),
    )
  }
  if (isIosShell()) {
    const bridge = window.SepzokIos
    if (!bridge?.systemUiRpc) {
      throw new Error(t('errors.statusBar.bridgeUnavailable'))
    }
    return parseRpcEnvelope(
      bridge.systemUiRpc(
        requireHostBridgeToken(),
        method,
        JSON.stringify(body),
      ),
    )
  }
  throw new Error(t('errors.statusBar.bridgeUnavailable'))
}

/**
 * Paint native window / WebView fill to match the visible page.
 * Does not set --pocket-status-bar-bg (that override is light-app only).
 */
export function pushNativeSystemUi(
  input: { themeColor: string; colorScheme: SystemUiColorScheme },
  options?: { throwOnFailure?: boolean },
): 'native' | 'none' {
  if (!hasNativeSystemUiBridge()) return 'none'
  try {
    const env = nativeSystemUiRpc('set', {
      themeColor: input.themeColor,
      colorScheme: input.colorScheme,
    })
    if (!env.ok) {
      throw new Error(
        env.body.error ||
          t('errors.statusBar.setFailedHttp', { status: env.status }),
      )
    }
    return 'native'
  } catch (err) {
    if (options?.throwOnFailure) throw err
    console.error('[pocket] statusBar native', err)
    return 'none'
  }
}

export function clearNativeSystemUi(): void {
  if (!hasNativeSystemUiBridge()) return
  try {
    const env = nativeSystemUiRpc('clear', {})
    if (!env.ok) {
      throw new Error(
        env.body.error ||
          t('errors.statusBar.clearFailedHttp', { status: env.status }),
      )
    }
  } catch (err) {
    console.error('[pocket] statusBar clear', err)
  }
}
