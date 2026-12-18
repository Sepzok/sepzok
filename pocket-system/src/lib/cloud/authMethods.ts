/** Public phone login method from GET /v1/auth/methods (short cache). */

import { isAndroidShell, isIosShell } from '../a2hs.ts'
import { t } from '../i18n/runtime.ts'
import { getCloudApiBase, getCloudProvider, isCloudBuild } from './commercial-core.ts'
import {
  FUSION_CARRIER_LOGIN_BUILD,
  fusionPhoneMethod,
  isFusionPhoneMethod,
} from './fusionLogin.ts'
import {
  CLIENT_PLATFORM_READ_CACHE_MS,
  createReadMemo,
  PUBLIC_AUTH_CONFIG_FETCH_MS,
} from './readMemo.ts'

/**
 * 'fusion' exists only in carrier builds. The open build narrows the union so
 * TypeScript rejects unreachable fusion code at compile time.
 */
export type PhoneAuthMethod =
  typeof FUSION_CARRIER_LOGIN_BUILD extends true
    ? 'fusion' | 'sms' | 'off'
    : 'sms' | 'off'

export type ResolvedPhoneAuth = {
  method: PhoneAuthMethod
  source: 'server' | 'legacy_sms'
}

export type PhoneAuthMethodLoad =
  | { status: 'ok'; resolved: ResolvedPhoneAuth }
  | { status: 'error'; message: string }

const authMethodsMemo = createReadMemo<PhoneAuthMethodLoad>(
  CLIENT_PLATFORM_READ_CACHE_MS,
)

function phoneAuthChannel(): 'app' | 'web' {
  return isAndroidShell() || isIosShell() ? 'app' : 'web'
}

function parsePhoneMethod(raw: unknown, channel: 'app' | 'web'): PhoneAuthMethod {
  if (channel === 'app') {
    if (FUSION_CARRIER_LOGIN_BUILD && isFusionPhoneMethod(raw))
      return fusionPhoneMethod()
    if (raw === 'sms' || raw === 'off') return raw
    return 'off'
  }
  if (raw === 'sms' || raw === 'off') return raw
  return 'off'
}

function legacySms(): PhoneAuthMethodLoad {
  return {
    status: 'ok',
    resolved: { method: 'sms', source: 'legacy_sms' },
  }
}

function legacyPhoneMethodFallback(): PhoneAuthMethodLoad {
  if (getCloudProvider() === 'supabase') {
    return {
      status: 'ok',
      resolved: { method: 'off', source: 'server' },
    }
  }
  return legacySms()
}

function methodsLoadFailed(): PhoneAuthMethodLoad {
  return {
    status: 'error',
    message: t('errors.cloud.authMethodsFailed'),
  }
}

export function clearPhoneAuthMethodCache(): void {
  authMethodsMemo.clear()
}

export async function loadPhoneAuthMethod(): Promise<PhoneAuthMethodLoad> {
  if (!isCloudBuild()) return legacySms()
  const base = getCloudApiBase()
  if (!base) return legacySms()
  const channel = phoneAuthChannel()
  const fusionBuild = FUSION_CARRIER_LOGIN_BUILD

  return authMethodsMemo.getOrLoad(async () => {
    let res: Response
    try {
      res = await fetch(`${base}/v1/auth/methods`, {
        signal: AbortSignal.timeout(PUBLIC_AUTH_CONFIG_FETCH_MS),
      })
    } catch {
      return channel === 'app' && fusionBuild ? methodsLoadFailed() : legacyPhoneMethodFallback()
    }
    if (res.status === 404) {
      return channel === 'app' && fusionBuild ? methodsLoadFailed() : legacyPhoneMethodFallback()
    }
    if (!res.ok) {
      return channel === 'app' && fusionBuild ? methodsLoadFailed() : legacyPhoneMethodFallback()
    }
    let data: unknown
    try {
      data = await res.json()
    } catch {
      return channel === 'app' && fusionBuild ? methodsLoadFailed() : legacyPhoneMethodFallback()
    }
    const phone = (data as { phone?: { app?: unknown; web?: unknown } })?.phone
    const raw = channel === 'app' ? phone?.app : phone?.web
    return {
      status: 'ok',
      resolved: {
        method: parsePhoneMethod(raw, channel),
        source: 'server',
      },
    }
  })
}
