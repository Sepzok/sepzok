import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  accountBodySlot,
  accountPageView,
  readAccountSlotSnapshot,
  syncAccountLoginFactor,
  writeAccountSlotSnapshot,
  emptyAccountSlotSnapshot,
} from './accountPageView.ts'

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
})

describe('accountPageView', () => {
  it('shows the session when a cached account exists', () => {
    assert.equal(
      accountPageView({ account: { id: 'u1' }, hasToken: true, settled: true }),
      'session',
    )
    assert.equal(
      accountPageView({ account: { id: 'u1' }, hasToken: false, settled: false }),
      'session',
    )
  })

  it('shows login only when there is no session token', () => {
    assert.equal(
      accountPageView({ account: null, hasToken: false, settled: true }),
      'login',
    )
    assert.equal(
      accountPageView({ account: null, hasToken: false, settled: false }),
      'login',
    )
  })

  it('does not treat a leftover token as a login form', () => {
    assert.equal(
      accountPageView({ account: null, hasToken: true, settled: false }),
      'loading',
    )
    assert.equal(
      accountPageView({ account: null, hasToken: true, settled: true }),
      'retry',
    )
  })

  it('keeps loading and retry inside the sign-in slot', () => {
    assert.equal(
      accountBodySlot({
        view: 'loading',
        accountCloud: 'available',
        loginFactor: 'sms',
        factorSettled: true,
      }),
      'pending',
    )
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'unknown',
        loginFactor: null,
        factorSettled: false,
      }),
      'form',
    )
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'unavailable',
        loginFactor: null,
        factorSettled: true,
      }),
      'notice',
    )
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'available',
        loginFactor: null,
        factorSettled: true,
      }),
      'retry',
    )
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'available',
        loginFactor: 'email',
        factorSettled: true,
      }),
      'form',
    )
  })

  it('keeps retry when a leftover token has a known login factor', () => {
    assert.equal(
      accountBodySlot({
        view: 'retry',
        accountCloud: 'available',
        loginFactor: 'email',
        factorSettled: true,
      }),
      'retry',
    )
    assert.equal(
      accountBodySlot({
        view: 'retry',
        accountCloud: 'unknown',
        loginFactor: 'email',
        factorSettled: true,
      }),
      'retry',
    )
    assert.equal(
      accountBodySlot({
        view: 'retry',
        accountCloud: 'available',
        loginFactor: null,
        factorSettled: true,
      }),
      'retry',
    )
  })

  it('keeps a region check failure apart from a known unavailable region', () => {
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'error',
        loginFactor: 'email',
        factorSettled: true,
      }),
      'check-failed',
    )
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'unknown',
        loginFactor: 'email',
        factorSettled: true,
        regionChecking: true,
      }),
      'pending',
    )
    assert.equal(
      accountBodySlot({
        view: 'login',
        accountCloud: 'unknown',
        loginFactor: 'email',
        factorSettled: true,
        regionChecking: false,
      }),
      'form',
    )
  })

  it('stores only the last resolved enums and keeps sibling fields', () => {
    installLocalStorageMock()
    assert.equal(readAccountSlotSnapshot().loginFactor, null)
    writeAccountSlotSnapshot({
      loginFactor: 'sms',
      requiresSms: true,
      phoneMethod: 'sms',
    })
    writeAccountSlotSnapshot({ seatNotice: 'none' })
    assert.deepEqual(readAccountSlotSnapshot(), {
      loginFactor: 'sms',
      requiresInvite: null,
      requiresSms: true,
      publicRegister: null,
      phoneMethod: 'sms',
      selfhostLogin: null,
      seatNotice: 'none',
      oauthGoogle: null,
      oauthApple: null,
    })
    writeAccountSlotSnapshot({
      loginFactor: 'token' as 'sms',
      phoneMethod: 'carrier' as 'sms',
    })
    const kept = readAccountSlotSnapshot()
    assert.equal(kept.loginFactor, null)
    assert.equal(kept.phoneMethod, null)
    assert.equal(kept.requiresSms, true)
  })

  it('picks the first-frame factor from the snapshot, then the legal pack', () => {
    const empty = emptyAccountSlotSnapshot()
    assert.equal(syncAccountLoginFactor(empty, 'zh-CN'), 'sms')
    assert.equal(syncAccountLoginFactor(empty, 'en'), 'email')
    assert.equal(syncAccountLoginFactor(empty, 'other'), null)
    assert.equal(
      syncAccountLoginFactor({ ...empty, loginFactor: 'invite_sms' }, 'en'),
      'invite_sms',
    )
  })

  it('ignores a corrupt snapshot instead of inventing a factor', () => {
    installLocalStorageMock()
    localStorage.setItem('sepzok.cloud.accountSlots.v1', '{')
    assert.equal(readAccountSlotSnapshot().loginFactor, null)
    localStorage.setItem(
      'sepzok.cloud.accountSlots.v1',
      JSON.stringify({ loginFactor: 'password', requiresSms: 'yes' }),
    )
    const read = readAccountSlotSnapshot()
    assert.equal(read.loginFactor, null)
    assert.equal(read.requiresSms, null)
  })
})
