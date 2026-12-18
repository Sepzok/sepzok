import { isAndroidShell, isIosShell, isMacShell } from '../a2hs.ts'

type Envelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export function peekHostBridgeToken(): string {
  if (typeof window === 'undefined') return ''
  return window.__sepzokHostBridgeToken?.trim() || ''
}

function hostToken(): string {
  const token = peekHostBridgeToken()
  if (!token) throw new Error('missing host bridge token')
  return token
}

/** Native RPC needs the process token; Android injects it after navigation starts. */
export function hasNativeDataStore(): boolean {
  if (typeof window === 'undefined' || !peekHostBridgeToken()) return false
  if (isAndroidShell() && typeof window.SepzokAndroid?.dataStoreRpc === 'function') {
    return true
  }
  if (isIosShell() && typeof window.SepzokIos?.dataStoreRpc === 'function') {
    return true
  }
  if (isMacShell() && typeof window.SepzokMac?.dataStoreRpc === 'function') {
    return true
  }
  return false
}

export function hasNativeSecureStore(): boolean {
  if (typeof window === 'undefined' || !peekHostBridgeToken()) return false
  if (
    isAndroidShell() &&
    typeof window.SepzokAndroid?.secureStoreRpc === 'function'
  ) {
    return true
  }
  if (isIosShell() && typeof window.SepzokIos?.secureStoreRpc === 'function') {
    return true
  }
  if (isMacShell() && typeof window.SepzokMac?.secureStoreRpc === 'function') {
    return true
  }
  return false
}

export function waitForHostBridgeToken(timeoutMs = 8000): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (!isAndroidShell() && !isIosShell() && !isMacShell()) return Promise.resolve()
  if (peekHostBridgeToken()) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const id = window.setInterval(() => {
      if (peekHostBridgeToken()) {
        window.clearInterval(id)
        resolve()
        return
      }
      if (Date.now() - started > timeoutMs) {
        window.clearInterval(id)
        reject(new Error('missing host bridge token'))
      }
    }, 20)
  })
}

export function nativeDataStoreRpc(
  method: string,
  body: Record<string, unknown> = {},
): Envelope {
  if (isAndroidShell()) {
    const android = window.SepzokAndroid
    if (!android || typeof android.dataStoreRpc !== 'function') {
      throw new Error('SepzokAndroid.dataStoreRpc unavailable')
    }
    return parseEnvelope(
      android.dataStoreRpc(hostToken(), method, JSON.stringify(body)),
    )
  }
  if (isIosShell()) {
    const ios = window.SepzokIos
    if (!ios || typeof ios.dataStoreRpc !== 'function') {
      throw new Error('SepzokIos.dataStoreRpc unavailable')
    }
    return parseEnvelope(ios.dataStoreRpc(hostToken(), method, JSON.stringify(body)))
  }
  if (isMacShell()) {
    const mac = window.SepzokMac
    if (!mac || typeof mac.dataStoreRpc !== 'function') {
      throw new Error('SepzokMac.dataStoreRpc unavailable')
    }
    return parseEnvelope(mac.dataStoreRpc(hostToken(), method, JSON.stringify(body)))
  }
  throw new Error('native data store only on installed app')
}

/** Soft envelope: 404 disabled/missing is not an exception. */
export function nativeEmuDevSessionRpc(
  method: string,
  body: Record<string, unknown> = {},
): Envelope | null {
  let raw: string | null = null
  if (isAndroidShell()) {
    const android = window.SepzokAndroid
    if (!android || typeof android.emuDevSessionRpc !== 'function') return null
    try {
      raw = android.emuDevSessionRpc(hostToken(), method, JSON.stringify(body))
    } catch {
      return null
    }
  } else if (isIosShell()) {
    const ios = window.SepzokIos
    if (!ios || typeof ios.emuDevSessionRpc !== 'function') return null
    try {
      raw = ios.emuDevSessionRpc(hostToken(), method, JSON.stringify(body))
    } catch {
      return null
    }
  } else if (isMacShell()) {
    const mac = window.SepzokMac
    if (!mac || typeof mac.emuDevSessionRpc !== 'function') return null
    try {
      raw = mac.emuDevSessionRpc(hostToken(), method, JSON.stringify(body))
    } catch {
      return null
    }
  } else {
    return null
  }
  let parsed: Envelope
  try {
    parsed = JSON.parse(raw) as Envelope
  } catch {
    return null
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    return null
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  return parsed
}

export function nativeSecureStoreRpc(
  method: string,
  body: Record<string, unknown> = {},
): Envelope {
  if (isAndroidShell()) {
    const android = window.SepzokAndroid
    if (!android || typeof android.secureStoreRpc !== 'function') {
      throw new Error('SepzokAndroid.secureStoreRpc unavailable')
    }
    return parseEnvelope(
      android.secureStoreRpc(hostToken(), method, JSON.stringify(body)),
    )
  }
  if (isIosShell()) {
    const ios = window.SepzokIos
    if (!ios || typeof ios.secureStoreRpc !== 'function') {
      throw new Error('SepzokIos.secureStoreRpc unavailable')
    }
    return parseEnvelope(
      ios.secureStoreRpc(hostToken(), method, JSON.stringify(body)),
    )
  }
  if (isMacShell()) {
    const mac = window.SepzokMac
    if (!mac || typeof mac.secureStoreRpc !== 'function') {
      throw new Error('SepzokMac.secureStoreRpc unavailable')
    }
    return parseEnvelope(
      mac.secureStoreRpc(hostToken(), method, JSON.stringify(body)),
    )
  }
  throw new Error('native secure store only on installed app')
}

function parseEnvelope(raw: string): Envelope {
  let parsed: Envelope
  try {
    parsed = JSON.parse(raw) as Envelope
  } catch {
    throw new Error('durable store bridge invalid json')
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error('durable store bridge invalid envelope')
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  if (!parsed.ok) {
    throw new Error(parsed.body.error || `durable store failed (${parsed.status})`)
  }
  return parsed
}
