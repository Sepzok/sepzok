import { isAndroidShell, isIosShell, isMacShell, isNativeShell } from './a2hs.ts'
import { t } from './i18n/runtime.ts'
import { requireHostBridgeToken } from './nativeHostBridge.ts'

export type OpenExternalUrlResult =
  | { ok: true }
  | { ok: false; error: string }

export function openExternalUrlErrorMessage(result: OpenExternalUrlResult): string | null {
  return result.ok === false ? result.error : null
}

type ShellRpcEnvelope = {
  ok?: boolean
  body?: { error?: string }
}

function parseEnvelope(raw: string): OpenExternalUrlResult {
  let env: ShellRpcEnvelope
  try {
    env = JSON.parse(raw) as ShellRpcEnvelope
  } catch {
    return { ok: false, error: t('errors.openExternal.invalidReply') }
  }
  if (env.ok === true) return { ok: true }
  const err =
    typeof env.body?.error === 'string' && env.body.error.trim()
      ? env.body.error.trim()
      : t('errors.openExternal.failed')
  return { ok: false, error: err }
}

/** `call` is undefined when the bridge lacks the method; it must invoke the method on the bridge object. */
function openOnInstalledBridge(
  call: ((token: string) => string) | undefined,
): OpenExternalUrlResult {
  if (!call) return { ok: false, error: t('errors.openExternal.missingBridge') }
  let token: string
  try {
    token = requireHostBridgeToken(() => new Error(t('errors.openExternal.hostToken')))
  } catch {
    return { ok: false, error: t('errors.openExternal.hostToken') }
  }
  return parseEnvelope(call(token))
}

function openOnAndroid(url: string): OpenExternalUrlResult {
  const bridge = window.SepzokAndroid
  const body = JSON.stringify({ url })
  return openOnInstalledBridge(
    typeof bridge?.systemUiRpc === 'function'
      ? (token) => bridge.systemUiRpc!(token, 'openExternal', body)
      : undefined,
  )
}

function openOnIos(url: string): OpenExternalUrlResult {
  const bridge = window.SepzokIos
  return openOnInstalledBridge(
    typeof bridge?.openExternalUrl === 'function'
      ? (token) => bridge.openExternalUrl!(token, url)
      : undefined,
  )
}

function openOnMac(url: string): OpenExternalUrlResult {
  const bridge = window.SepzokMac
  return openOnInstalledBridge(
    typeof bridge?.openExternalUrl === 'function'
      ? (token) => bridge.openExternalUrl!(token, url)
      : undefined,
  )
}

function resolveUrlForOpen(url: string): string {
  const trimmed = url.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (typeof window !== 'undefined') {
    const origin = window.location.origin
    if (origin && origin !== 'null') {
      return `${origin}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`
    }
  }
  return trimmed
}

/** Open an https URL in the system browser (installed app) or a new tab (web). */
export function openExternalUrl(url: string): OpenExternalUrlResult {
  const target = resolveUrlForOpen(url)
  if (isAndroidShell()) return openOnAndroid(target)
  if (isIosShell()) return openOnIos(target)
  if (isMacShell()) return openOnMac(target)
  if (isNativeShell()) {
    return { ok: false, error: t('errors.openExternal.unsupportedShell') }
  }
  // A `noopener` feature makes window.open return null even on success, so a
  // blocked popup could not be told apart; drop the opener by hand instead.
  const opened = window.open(target, '_blank')
  if (!opened) {
    return { ok: false, error: t('errors.openExternal.failed') }
  }
  opened.opener = null
  return { ok: true }
}