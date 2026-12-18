/** Open channels have no carrier-login plugin. */

import type { PhoneAuthMethod } from './authMethods.ts'
import type { CloudAccount } from './types.ts'
import { FUSION_CARRIER_LOGIN_BUILD } from './carrierLoginGate.ts'

export function fusionAuthAvailable(): boolean {
  return false
}

/**
 * Compile-time carrier-login gate. The literal lives in the leaf module
 * `carrierLoginGate.ts` so locale catalogs can read it without pulling this
 * module (and its i18n runtime dependency) into an import cycle. Re-exported
 * here for callers that already import from this module.
 */
export { FUSION_CARRIER_LOGIN_BUILD }

/** Runtime-safe method check; folds to `false` outside the carrier build. */
export function isFusionPhoneMethod(method: unknown): boolean {
  return FUSION_CARRIER_LOGIN_BUILD && method === 'fusion'
}

/**
 * Only reachable behind FUSION_CARRIER_LOGIN_BUILD. The overseas
 * PhoneAuthMethod union has no 'fusion' member, hence the widening cast.
 */
export function fusionPhoneMethod(): PhoneAuthMethod {
  return 'fusion' as string as PhoneAuthMethod
}

export type FusionLoginInput = {
  inviteCode?: string
  phoneAppMethod?: 'fusion' | 'sms' | 'off'
}

export type FusionLoginOutcome =
  | { status: 'signed-in'; user: CloudAccount }
  | { status: 'fallback' }
  | { status: 'cancelled' }
  | { status: 'error'; message: string }

export async function loginWithFusion(
  _input?: FusionLoginInput,
): Promise<FusionLoginOutcome> {
  return { status: 'fallback' }
}
