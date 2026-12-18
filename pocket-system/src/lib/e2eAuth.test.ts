import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { getCloudSessionToken } from './cloud/prefs.ts'
import { hasLegalAccepted } from './cloud/serviceProfile.ts'
import {
  applyE2eAuthMode,
  E2E_AUTH_INVITE,
  E2E_AUTH_PHONE,
  E2E_AUTH_SMS,
  e2eAuthLoginNetworkAttempts,
  isE2eAuthMockActive,
  isE2eSuppressA2hs,
  promoteE2eLoginToSessionReload,
  resetE2eAuthForTests,
  tryE2eMockGetMe,
  tryE2eMockPhoneLogin,
  tryE2eMockSendPhoneCode,
} from './e2eAuth.ts'
import { getInviteGateState } from './inviteGate.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
  resetE2eAuthForTests()
})

describe('e2eAuth', () => {
  it('session mode writes a token and settles invite', () => {
    installLocalStorageMock()
    applyE2eAuthMode('session')
    assert.equal(getCloudSessionToken(), 'e2e-mock-session')
    assert.equal(getInviteGateState(), 'redeemed')
    assert.equal(isE2eSuppressA2hs(), true)
  })

  it('login mock accepts fixture and never counts as network', () => {
    installLocalStorageMock()
    applyE2eAuthMode('login')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(tryE2eMockSendPhoneCode(E2E_AUTH_PHONE), true)
    const result = tryE2eMockPhoneLogin({
      phone: E2E_AUTH_PHONE,
      smsCode: E2E_AUTH_SMS,
      inviteCode: E2E_AUTH_INVITE,
    })
    assert.equal(result?.user.phone, E2E_AUTH_PHONE)
    assert.equal(getCloudSessionToken(), 'e2e-mock-session')
    assert.equal(e2eAuthLoginNetworkAttempts(), 0)
  })

  it('wrong sms fails without counting a real login fetch', () => {
    installLocalStorageMock()
    applyE2eAuthMode('login')
    assert.throws(
      () =>
        tryE2eMockPhoneLogin({
          phone: E2E_AUTH_PHONE,
          smsCode: '111111',
          inviteCode: E2E_AUTH_INVITE,
        }),
      /bad sms/,
    )
    assert.equal(getCloudSessionToken(), null)
    assert.equal(e2eAuthLoginNetworkAttempts(), 0)
  })

  it('login clears a leftover session instead of keeping it', () => {
    installLocalStorageMock()
    applyE2eAuthMode('session')
    assert.equal(getCloudSessionToken(), 'e2e-mock-session')
    applyE2eAuthMode('login')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getInviteGateState(), null)
  })

  it('promotes the login surface to a session boot after redeem', () => {
    const assigned = []
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: {
        href: 'http://127.0.0.1:5173/?pocket-e2e=1&pocket-e2e-auth=login',
        assign(next) {
          assigned.push(String(next))
        },
      },
    })
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { documentElement: { dataset: { pocketE2eAuth: 'login' } } },
    })
    assert.equal(promoteE2eLoginToSessionReload(), true)
    assert.match(assigned[0] ?? '', /pocket-e2e-auth=session/)
    Reflect.deleteProperty(globalThis, 'location')
    Reflect.deleteProperty(globalThis, 'document')
  })

  it('guest does not write a session', () => {
    installLocalStorageMock()
    applyE2eAuthMode('guest')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getInviteGateState(), 'skipped')
    assert.equal(isE2eAuthMockActive(), true)
  })

  it('live keeps e2e chrome without a mock token so loopback JWT can adopt', () => {
    installLocalStorageMock()
    applyE2eAuthMode('live')
    assert.equal(getCloudSessionToken(), null)
    assert.equal(getInviteGateState(), 'redeemed')
    assert.equal(isE2eAuthMockActive(), false)
    assert.equal(hasLegalAccepted(), true)
    assert.equal(tryE2eMockGetMe(), null)
  })

  it('session marks legal accepted so signed-in settings skip reconsent', () => {
    installLocalStorageMock()
    applyE2eAuthMode('session')
    assert.equal(hasLegalAccepted(), true)
    assert.equal(getCloudSessionToken(), 'e2e-mock-session')
  })

  it('getMe stays on the mock session and is silent for guest', () => {
    installLocalStorageMock()
    applyE2eAuthMode('guest')
    assert.equal(tryE2eMockGetMe(), null)
    applyE2eAuthMode('session')
    const me = tryE2eMockGetMe()
    assert.equal(me?.id, 'e2e-user')
    assert.equal(getCloudSessionToken(), 'e2e-mock-session')
  })
})
