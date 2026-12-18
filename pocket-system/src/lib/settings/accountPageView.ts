/** Account settings body: token without a cached user is not a login form.
 *
 * `loading` and `retry` fill the sign-in slot. They are not a second page tree.
 */

import { resolveAccountAuthChrome, type AccountLoginFactor } from './accountAuthChrome.ts'
import { registrationSeatNotice } from '../cloud/registrationSeatNotice.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import type { AccountCloudAvailabilityStatus } from '../cloud/accountCloudAvailability.ts'

export type AccountPageView = 'session' | 'login' | 'loading' | 'retry'

const ACCOUNT_SLOT_SNAPSHOT_KEY = 'sepzok.cloud.accountSlots.v1'

export type AccountPhoneMethod = 'fusion' | 'sms' | 'off'
export type AccountSelfhostSlot = 'pair' | 'password'
export type AccountSeatSlot = 'full' | 'closed' | 'none'

/** Last resolved account-page enums. No secrets. Read synchronously on first paint. */
export type AccountSlotSnapshot = {
  loginFactor: AccountLoginFactor | null
  requiresInvite: boolean | null
  requiresSms: boolean | null
  publicRegister: boolean | null
  phoneMethod: AccountPhoneMethod | null
  selfhostLogin: AccountSelfhostSlot | null
  seatNotice: AccountSeatSlot | null
  /** Last resolved Google / Apple buttons. Null means the slot is still reserved. */
  oauthGoogle: boolean | null
  oauthApple: boolean | null
}

export type AccountLoginForm = Pick<
  AccountSlotSnapshot,
  'loginFactor' | 'requiresInvite' | 'requiresSms' | 'publicRegister' | 'seatNotice'
>

/** A failed probe or a blocked region has no login policy to cache or freeze. */
export function accountLoginFormFromConfig(cfg: {
  accountCloudAvailable?: boolean
  loginFactor?: AccountLoginFactor
  publicRegister?: boolean
  registrationOpen?: boolean
  maxUsers?: number
  requiresInvite?: boolean
  requiresSms?: boolean
  inviteRedeem?: boolean
}): AccountLoginForm | null {
  if (cfg.accountCloudAvailable === false || !isLoginFactor(cfg.loginFactor)) return null
  const chrome = resolveAccountAuthChrome(cfg)
  return {
    loginFactor: cfg.loginFactor,
    requiresInvite: chrome.requiresInvite,
    requiresSms: chrome.requiresSms,
    publicRegister: cfg.publicRegister === true,
    seatNotice: registrationSeatNotice(cfg) ?? 'none',
  }
}

/** Keep visible fields stable, but let the next successful probe replace a notice. */
export function freezeAccountLoginForm(
  current: AccountLoginForm | null,
  status: AccountCloudAvailabilityStatus,
  resolved?: AccountLoginForm | null,
): AccountLoginForm | null {
  if (status === 'unavailable' || status === 'error') return null
  return current ?? resolved ?? null
}

export function emptyAccountSlotSnapshot(): AccountSlotSnapshot {
  return {
    loginFactor: null,
    requiresInvite: null,
    requiresSms: null,
    publicRegister: null,
    phoneMethod: null,
    selfhostLogin: null,
    seatNotice: null,
    oauthGoogle: null,
    oauthApple: null,
  }
}

/** Login form on the first frame: cached factor, otherwise the channel legal pack. */
export function syncAccountLoginFactor(
  snap: Pick<AccountSlotSnapshot, 'loginFactor'>,
  legalPack: string,
): AccountLoginFactor | null {
  if (snap.loginFactor) return snap.loginFactor
  if (legalPack === 'en') return 'email'
  if (legalPack === 'zh-CN') return 'sms'
  return null
}

/**
 * Health pair that turns external checkout rows on in the billing channel.
 * The open build ignores the argument and stays off, so the probe does not
 * mount rows there. The channel build answers from this pair, which lets the
 * account page reserve the rows before live health arrives.
 * `open` means a signed-in account can start card checkout.
 */
/** Open build stays off; channel billing replaces the provider id at runtime. */
export const EXTERNAL_CHECKOUT_SLOT_PROBE = {
  paymentProvider: '',
  billingAccess: 'open' as const,
}

function isLoginFactor(value: unknown): value is AccountLoginFactor {
  return (
    value === 'invite' ||
    value === 'invite_sms' ||
    value === 'sms' ||
    value === 'email'
  )
}

function isPhoneMethod(value: unknown): value is AccountPhoneMethod {
  return value === 'fusion' || value === 'sms' || value === 'off'
}

function isSelfhostSlot(value: unknown): value is AccountSelfhostSlot {
  return value === 'pair' || value === 'password'
}

function isSeatSlot(value: unknown): value is AccountSeatSlot {
  return value === 'full' || value === 'closed' || value === 'none'
}

function boolOrNull(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

export function readAccountSlotSnapshot(): AccountSlotSnapshot {
  const empty = emptyAccountSlotSnapshot()
  try {
    const raw = hostStorageGet(ACCOUNT_SLOT_SNAPSHOT_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<AccountSlotSnapshot>
    return {
      loginFactor: isLoginFactor(parsed.loginFactor) ? parsed.loginFactor : null,
      requiresInvite: boolOrNull(parsed.requiresInvite),
      requiresSms: boolOrNull(parsed.requiresSms),
      publicRegister: boolOrNull(parsed.publicRegister),
      phoneMethod: isPhoneMethod(parsed.phoneMethod) ? parsed.phoneMethod : null,
      selfhostLogin: isSelfhostSlot(parsed.selfhostLogin) ? parsed.selfhostLogin : null,
      seatNotice: isSeatSlot(parsed.seatNotice) ? parsed.seatNotice : null,
      oauthGoogle: boolOrNull(parsed.oauthGoogle),
      oauthApple: boolOrNull(parsed.oauthApple),
    }
  } catch {
    return empty
  }
}

export function writeAccountSlotSnapshot(patch: Partial<AccountSlotSnapshot>): void {
  const next = { ...readAccountSlotSnapshot(), ...patch }
  hostStorageSet(
    ACCOUNT_SLOT_SNAPSHOT_KEY,
    JSON.stringify({
      loginFactor: isLoginFactor(next.loginFactor) ? next.loginFactor : null,
      requiresInvite: boolOrNull(next.requiresInvite),
      requiresSms: boolOrNull(next.requiresSms),
      publicRegister: boolOrNull(next.publicRegister),
      phoneMethod: isPhoneMethod(next.phoneMethod) ? next.phoneMethod : null,
      selfhostLogin: isSelfhostSlot(next.selfhostLogin) ? next.selfhostLogin : null,
      seatNotice: isSeatSlot(next.seatNotice) ? next.seatNotice : null,
      oauthGoogle: boolOrNull(next.oauthGoogle),
      oauthApple: boolOrNull(next.oauthApple),
    } satisfies AccountSlotSnapshot),
  )
}

export function accountPageView(input: {
  account: unknown
  hasToken: boolean
  settled: boolean
}): AccountPageView {
  if (input.account) return 'session'
  if (!input.hasToken) return 'login'
  return input.settled ? 'retry' : 'loading'
}

/** What the signed-out form slot shows. `loading` stays inside this slot. */
export function accountBodySlot(input: {
  view: AccountPageView
  accountCloud: AccountCloudAvailabilityStatus
  loginFactor: AccountLoginFactor | null
  factorSettled: boolean
  regionChecking?: boolean
}): 'pending' | 'retry' | 'notice' | 'check-failed' | 'form' {
  if (input.view === 'loading') return 'pending'
  // A leftover token is still a session. Retry stays in that slot; the
  // credential form is only for view=login (no token).
  if (input.view === 'retry') return 'retry'
  if (input.accountCloud === 'unavailable') return 'notice'
  if (input.accountCloud === 'error') return 'check-failed'
  if (input.accountCloud === 'unknown' && input.regionChecking === true) {
    return 'pending'
  }
  // Signed-out: the form is already the page. An unsettled factor uses the
  // synchronous default; config may correct fields later. A settled empty
  // factor on an available cloud is the refresh row.
  if (input.view === 'login') {
    if (!input.factorSettled || input.loginFactor != null) return 'form'
    if (input.accountCloud === 'available') return 'retry'
    return 'form'
  }
  if (!input.factorSettled) return 'pending'
  if (input.loginFactor != null) return 'form'
  if (input.accountCloud !== 'available') return 'retry'
  return 'retry'
}
