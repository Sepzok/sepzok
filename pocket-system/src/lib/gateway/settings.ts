import { isAndroidShell, isIosShell, isNativeShell } from '../a2hs'
import { t } from '../i18n/runtime.ts'
import {
  ANDROID_GATEWAY_BASE,
  IOS_GATEWAY_BASE,
  nativeGatewayBaseUrl,
} from './androidBridge'
import type { GatewaySettings } from './types'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

const devPort = import.meta.env?.DEV && typeof window !== 'undefined' &&
  window.location?.hostname === '127.0.0.1' && !isNativeShell()
  ? import.meta.env.VITE_DEV_GATEWAY_PORT
  : undefined
if (devPort !== undefined && (!/^[1-9]\d{3,4}$/.test(devPort) || Number(devPort) > 65535 ||
    Number(devPort) < 1024 || devPort === '18402')) throw new Error('Invalid dedicated gateway port')
const STORAGE_KEY = devPort ? `sepzok.gateway.dev.${devPort}` : 'sepzok.gateway.v1'
const DEFAULT_BASE = `http://127.0.0.1:${devPort ?? '18402'}`

function assertBaseUrl(baseUrl: string): void {
  if (isAndroidShell()) {
    if (baseUrl !== ANDROID_GATEWAY_BASE) {
      throw new Error(
        t('errors.gateway.androidBaseUrlFixed', { baseUrl: ANDROID_GATEWAY_BASE }),
      )
    }
    return
  }
  if (isIosShell()) {
    if (baseUrl !== IOS_GATEWAY_BASE) {
      throw new Error(
        t('errors.gateway.iosBaseUrlFixed', { baseUrl: IOS_GATEWAY_BASE }),
      )
    }
    return
  }
  if (
    !baseUrl.startsWith('http://127.0.0.1:') &&
    !baseUrl.startsWith('http://localhost:')
  ) {
    throw new Error(t('errors.gateway.baseUrlMustLoopback'))
  }
}

export function loadGatewaySettings(): GatewaySettings {
  if (isNativeShell()) {
    const forcedBase = nativeGatewayBaseUrl()
    try {
      const raw = hostStorageGet(STORAGE_KEY)
      if (!raw) {
        return { baseUrl: forcedBase, hostSessionSecret: '' }
      }
      const parsed = JSON.parse(raw) as Partial<GatewaySettings>
      return {
        baseUrl: forcedBase,
        hostSessionSecret: parsed.hostSessionSecret || '',
      }
    } catch {
      return { baseUrl: forcedBase, hostSessionSecret: '' }
    }
  }

  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) {
      return { baseUrl: DEFAULT_BASE, hostSessionSecret: '' }
    }
    const parsed = JSON.parse(raw) as Partial<GatewaySettings>
    const baseUrl = (parsed.baseUrl || DEFAULT_BASE).trim().replace(/\/$/, '')
    assertBaseUrl(baseUrl)
    return {
      baseUrl,
      hostSessionSecret: parsed.hostSessionSecret || '',
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('loopback')) throw err
    return { baseUrl: DEFAULT_BASE, hostSessionSecret: '' }
  }
}

export function saveGatewaySettings(settings: GatewaySettings): void {
  const baseUrl = isNativeShell()
    ? nativeGatewayBaseUrl()
    : settings.baseUrl.trim().replace(/\/$/, '')
  assertBaseUrl(baseUrl)
  hostStorageSet(
    STORAGE_KEY,
    JSON.stringify({
      baseUrl,
      hostSessionSecret: settings.hostSessionSecret.trim(),
    }),
  )
}

export function clearGatewaySettings(): void {
  hostStorageRemove(STORAGE_KEY)
}
