import { useCallback, useEffect, useRef, useState } from 'react'
import {
  readAccountSlotSnapshot,
  writeAccountSlotSnapshot,
} from '../settings/accountPageView.ts'
import {
  clearPhoneAuthMethodCache,
  loadPhoneAuthMethod,
  type PhoneAuthMethod,
} from './authMethods.ts'
import {
  FUSION_CARRIER_LOGIN_BUILD,
  isFusionPhoneMethod,
} from './fusionLogin.ts'

type FusionPhoneLoginSurface =
  | (typeof FUSION_CARRIER_LOGIN_BUILD extends true
      ? { kind: 'fusion_ready' }
      : never)
  | (typeof FUSION_CARRIER_LOGIN_BUILD extends true
      ? { kind: 'fusion_unavailable' }
      : never)

export type PhoneLoginSurface =
  | { kind: 'loading' }
  | { kind: 'sms' }
  | { kind: 'off' }
  | { kind: 'methods_error'; message: string }
  | FusionPhoneLoginSurface

/** Overseas builds fold these to `false`; the carrier build keeps the checks. */
export function isFusionReadySurface(surface: PhoneLoginSurface): boolean {
  return (
    FUSION_CARRIER_LOGIN_BUILD &&
    (surface.kind as string) === 'fusion_ready'
  )
}

export function isFusionUnavailableSurface(surface: PhoneLoginSurface): boolean {
  return (
    FUSION_CARRIER_LOGIN_BUILD &&
    (surface.kind as string) === 'fusion_unavailable'
  )
}

/** Surface shown while auth methods load: carrier one-tap panel, otherwise SMS. */
export function fusionCarrierPendingSurface(): PhoneLoginSurface {
  return FUSION_CARRIER_LOGIN_BUILD
    ? ({ kind: 'fusion_ready' } as { kind: string } as PhoneLoginSurface)
    : { kind: 'sms' }
}

function fusionProbeSurface(fusionBridgeReady: boolean): PhoneLoginSurface {
  return fusionBridgeReady
    ? ({ kind: 'fusion_ready' } as { kind: string } as PhoneLoginSurface)
    : ({ kind: 'fusion_unavailable' } as { kind: string } as PhoneLoginSurface)
}

export function usePhoneLoginMethod(
  fusionBridgeReady: boolean,
  enabled = true,
): {
  surface: PhoneLoginSurface
  phoneAuthMethod: PhoneAuthMethod | null
  retryMethods: () => void
} {
  const cachedMethod = readAccountSlotSnapshot().phoneMethod
  const [phoneAuthMethod, setPhoneAuthMethod] = useState<PhoneAuthMethod | null>(
    cachedMethod == null ? null : (cachedMethod as string as PhoneAuthMethod),
  )
  const [methodsError, setMethodsError] = useState<string | null>(null)
  const [methodsLoading, setMethodsLoading] = useState(cachedMethod == null)
  const [epoch, setEpoch] = useState(0)
  const methodRef = useRef(phoneAuthMethod)
  methodRef.current = phoneAuthMethod

  const retryMethods = useCallback(() => {
    clearPhoneAuthMethodCache()
    setPhoneAuthMethod(null)
    setMethodsError(null)
    setMethodsLoading(true)
    setEpoch((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!enabled) {
      // Consent gate: do not send the anonymous methods probe before the
      // user has accepted the legal docs. Fall back to the cached method
      // (or SMS) until consent enables the real fetch.
      setMethodsLoading(false)
      return undefined
    }
    let cancelled = false
    void (async () => {
      const loaded = await loadPhoneAuthMethod()
      if (cancelled) return
      setMethodsLoading(false)
      if (loaded.status === 'error') {
        if (methodRef.current == null) setMethodsError(loaded.message)
        return
      }
      setMethodsError(null)
      if (methodRef.current == null) setPhoneAuthMethod(loaded.resolved.method)
      writeAccountSlotSnapshot({ phoneMethod: loaded.resolved.method })
    })()
    return () => {
      cancelled = true
    }
  }, [epoch, enabled])

  const surface = ((): PhoneLoginSurface => {
    if (methodsLoading && !phoneAuthMethod) return { kind: 'loading' }
    if (methodsError && !phoneAuthMethod) {
      return { kind: 'methods_error', message: methodsError }
    }
    if (phoneAuthMethod === 'off') return { kind: 'off' }
    if (phoneAuthMethod === 'sms') return { kind: 'sms' }
    if (FUSION_CARRIER_LOGIN_BUILD && isFusionPhoneMethod(phoneAuthMethod)) {
      return fusionProbeSurface(fusionBridgeReady)
    }
    return { kind: 'sms' }
  })()

  return { surface, phoneAuthMethod, retryMethods }
}
