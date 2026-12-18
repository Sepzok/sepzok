import { CloudApiError } from './cloud/commercial-core.ts'
import { setCloudEnabled } from './cloud/commercial-core.ts'
import {
  clearCloudLocalState,
  getCloudSessionToken,
  saveCachedCloudAccount,
  setCloudSessionToken,
  setLastPhone,
} from './cloud/prefs.ts'
import type { CloudAccount } from './cloud/types.ts'
import { setLegalAccepted } from './cloud/serviceProfile.ts'
import { markCreateGuideDone } from './createGuide/state.ts'
import { markFirstRunDone } from './firstRun/state.ts'
import { clearInviteGateState, setInviteGateState } from './inviteGate.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import {
  E2E_AUTH_QUERY,
  isE2eLoginSurface,
  parseE2eQuery,
  resolveE2eAuthMode,
  type E2eAuthMode,
} from './e2eQuery.ts'
import { E2E_MOCK_CLOUD_ACCOUNT_ID } from './workspace/id.ts'

export const E2E_AUTH_PHONE = '13800138000'
export const E2E_AUTH_SMS = '000000'
export const E2E_AUTH_INVITE = '000000'
export const E2E_AUTH_TOKEN = 'e2e-mock-session'
export const E2E_SUPPRESS_A2HS_KEY = 'sepzok.e2e.suppressA2hs.v1'

let installedMode: E2eAuthMode | null = null
let loginNetworkAttempts = 0

export function e2eAuthLoginNetworkAttempts(): number {
  return loginNetworkAttempts
}

export function resetE2eAuthForTests(): void {
  installedMode = null
  loginNetworkAttempts = 0
}

export function isE2eAuthMockActive(): boolean {
  return (
    installedMode === 'session' ||
    installedMode === 'login' ||
    installedMode === 'guest'
  )
}

export function currentE2eAuthMode(): E2eAuthMode | null {
  return installedMode
}

function mockAccount(): CloudAccount {
  return {
    id: E2E_MOCK_CLOUD_ACCOUNT_ID,
    email: 'e2e@pocket.test',
    phone: E2E_AUTH_PHONE,
    displayName: 'E2E',
    plan: 'e2e',
    quotaLimit: 0,
    quotaUsed: 0,
    quotaRemaining: 0,
    hasDiagnosticConsent: false,
    accountStatus: 'active',
  }
}

function writeMockSession(): CloudAccount {
  setCloudSessionToken(E2E_AUTH_TOKEN)
  const user = mockAccount()
  saveCachedCloudAccount(user)
  setLastPhone(E2E_AUTH_PHONE)
  try {
    setCloudEnabled(true)
  } catch {
    /* missing API base must not block the mock session */
  }
  return user
}

export function applyE2eAuthMode(mode: E2eAuthMode): void {
  installedMode = mode
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(E2E_SUPPRESS_A2HS_KEY, '1')
  }
  markCreateGuideDone()
  if (mode === 'session') {
    writeMockSession()
    setInviteGateState('redeemed')
    markFirstRunDone()
    // Match live: signed-in chrome must not show legal reconsent empty box.
    setLegalAccepted(true)
    return
  }
  if (mode === 'live') {
    setInviteGateState('redeemed')
    markFirstRunDone()
    // Official LLM waits on the in-app agreement modal. Live JWT verify
    // must not sit behind "不同意" — that never sends /v1/llm.
    setLegalAccepted(true)
    return
  }
  if (mode === 'guest') {
    setInviteGateState('skipped')
    markFirstRunDone()
    return
  }
  clearCloudLocalState()
  clearInviteGateState()
  markFirstRunDone()
}

export function installE2eAuthFromSearch(search: string): E2eAuthMode | null {
  const parsed = parseE2eQuery(search)
  if (!parsed.enabled && parsed.auth == null) return null
  const mode = resolveE2eAuthMode(parsed)
  applyE2eAuthMode(mode)
  return mode
}

/** After a successful mock login, boot as a signed-in session so reload does not wipe the token. */
export function promoteE2eLoginToSessionReload(): boolean {
  if (typeof location === 'undefined') return false
  if (!isE2eLoginSurface()) return false
  const url = new URL(location.href)
  url.searchParams.set(E2E_AUTH_QUERY, 'session')
  location.assign(url.toString())
  return true
}

function requireLoginMock(): boolean {
  return installedMode === 'login'
}

/** Keep /v1/me on the mock session so a 401 does not wipe e2e login. */
export function tryE2eMockGetMe(): CloudAccount | null {
  if (installedMode !== 'session' && installedMode !== 'login') return null
  if (getCloudSessionToken() !== E2E_AUTH_TOKEN) return null
  return writeMockSession()
}

export function tryE2eMockSendPhoneCode(phone: string): boolean {
  if (!requireLoginMock()) return false
  if (phone.trim() !== E2E_AUTH_PHONE) {
    throw new CloudApiError('e2e mock: unknown phone', 400, 'e2e_phone')
  }
  return true
}

export function tryE2eMockPhoneLogin(input: {
  phone: string
  inviteCode?: string
  smsCode?: string
}): { user: CloudAccount } | null {
  if (!requireLoginMock()) return null
  if (input.phone.trim() !== E2E_AUTH_PHONE) {
    throw new CloudApiError('e2e mock: unknown phone', 400, 'e2e_phone')
  }
  if ((input.smsCode ?? '').trim() !== E2E_AUTH_SMS) {
    throw new CloudApiError('e2e mock: bad sms', 400, 'e2e_sms')
  }
  if ((input.inviteCode ?? '').trim() !== E2E_AUTH_INVITE) {
    throw new CloudApiError('e2e mock: bad invite', 400, 'e2e_invite')
  }
  const user = writeMockSession()
  setInviteGateState('redeemed')
  return { user }
}

export function noteE2eAuthNetworkAttempt(): void {
  loginNetworkAttempts += 1
}

export function isE2eSuppressA2hs(): boolean {
  if (typeof localStorage === 'undefined') return false
  return hostStorageGet(E2E_SUPPRESS_A2HS_KEY) === '1'
}
