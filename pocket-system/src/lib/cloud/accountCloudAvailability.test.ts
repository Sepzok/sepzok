import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  __resetAccountCloudAvailabilityForTests,
  getAccountCloudAvailability,
  refreshAccountCloudAvailability,
  type AccountCloudConfigProbe,
} from './accountCloudAvailability.ts'
import {
  accountLoginFormFromConfig,
  freezeAccountLoginForm,
} from '../settings/accountPageView.ts'
import { resolveAccountAuthChrome } from '../settings/accountAuthChrome.ts'
import { phoneAuthVisibleFields } from './phoneAuthFields.ts'

const CACHE_KEY = 'sepzok.cloud.accountCloudAvailability.v1'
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
  __resetAccountCloudAvailabilityForTests()
})

describe('accountCloudAvailability', () => {
  it('reads the cached resolution on the first paint', () => {
    installLocalStorageMock()
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        status: 'unavailable',
        message: 'blocked in test',
        checkedAt: 123,
      }),
    )
    __resetAccountCloudAvailabilityForTests()
    assert.deepEqual(getAccountCloudAvailability(), {
      status: 'unavailable',
      message: 'blocked in test',
      checkedAt: 123,
      refreshing: false,
    })
  })

  it('ignores a corrupt cache instead of inventing a region', () => {
    installLocalStorageMock()
    localStorage.setItem(CACHE_KEY, '{')
    __resetAccountCloudAvailabilityForTests()
    assert.equal(getAccountCloudAvailability().status, 'unknown')
  })

  it('resolves a fresh check and persists only resolved availability', async () => {
    installLocalStorageMock()
    __resetAccountCloudAvailabilityForTests()
    let seen: { fresh?: boolean } | undefined
    const state = await refreshAccountCloudAvailability({
      load: async (options): Promise<AccountCloudConfigProbe> => {
        seen = options
        return {
          accountCloudAvailable: false,
          accountCloudMessage: 'blocked in test',
        }
      },
    })
    assert.equal(seen, undefined)
    assert.equal(state.status, 'unavailable')
    assert.equal(state.message, 'blocked in test')
    assert.equal(state.refreshing, false)
    assert.equal(typeof state.checkedAt, 'number')
    assert.deepEqual(JSON.parse(localStorage.getItem(CACHE_KEY)!), {
      status: 'unavailable',
      message: 'blocked in test',
      checkedAt: state.checkedAt,
    })
  })

  it('passes fresh on an explicit refresh and updates the state', async () => {
    installLocalStorageMock()
    __resetAccountCloudAvailabilityForTests()
    let seen: { fresh?: boolean } | undefined
    const state = await refreshAccountCloudAvailability({
      force: true,
      load: async (options) => {
        seen = options
        return { accountCloudAvailable: true }
      },
    })
    assert.equal(seen?.fresh, true)
    assert.equal(state.status, 'available')
    assert.equal(state.message, null)
  })

  it('keeps a failed check as error and does not overwrite the cached resolution', async () => {
    installLocalStorageMock()
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ status: 'unavailable', message: 'cached', checkedAt: 1 }),
    )
    __resetAccountCloudAvailabilityForTests()
    const state = await refreshAccountCloudAvailability({
      load: async () => {
        throw new Error('network down')
      },
    })
    assert.equal(state.status, 'error')
    assert.equal(state.message, null)
    assert.equal(state.checkedAt, 1)
    assert.equal(JSON.parse(localStorage.getItem(CACHE_KEY)!).status, 'unavailable')
    __resetAccountCloudAvailabilityForTests()
    assert.equal(getAccountCloudAvailability().status, 'unavailable')
  })

  for (const initial of ['error', 'unavailable'] as const) {
    it(`replaces stale fields after ${initial} and restores SMS and invite on retry`, async () => {
      installLocalStorageMock()
      const cached = accountLoginFormFromConfig({
        loginFactor: 'email', publicRegister: false, registrationOpen: false,
      })
      const blocked = await refreshAccountCloudAvailability({
        load: async () => {
          if (initial === 'error') throw new Error('network down')
          return { accountCloudAvailable: false, loginFactor: 'email' }
        },
      })
      assert.equal(blocked.status, initial)
      assert.equal(blocked.loginForm, null)
      const frozen = freezeAccountLoginForm(cached, blocked.status, blocked.loginForm)
      assert.equal(frozen, null)
      const retry = await refreshAccountCloudAvailability({
        force: true,
        load: async () => ({
          accountCloudAvailable: true, loginFactor: 'invite_sms',
          requiresSms: true, inviteRedeem: true, registrationOpen: true,
        }),
      })
      const form = freezeAccountLoginForm(frozen, retry.status, retry.loginForm)
      assert.ok(form)
      assert.equal(form.loginFactor, 'invite_sms')
      assert.deepEqual(phoneAuthVisibleFields(resolveAccountAuthChrome(form)), {
        showInvite: true, showSms: true, showSendSms: true,
      })
      assert.equal(freezeAccountLoginForm(form, 'available', cached), form)
      assert.equal('loginForm' in JSON.parse(localStorage.getItem(CACHE_KEY)!), false)
    })
  }

  it('restores public email registration without a stale seat notice after retry', async () => {
    installLocalStorageMock()
    const blocked = await refreshAccountCloudAvailability({
      load: async () => ({ accountCloudAvailable: false, publicRegister: false }),
    })
    const retry = await refreshAccountCloudAvailability({
      force: true,
      load: async () => ({
        accountCloudAvailable: true, loginFactor: 'email',
        publicRegister: true, registrationOpen: true,
      }),
    })
    const previous = accountLoginFormFromConfig({
      loginFactor: 'email', publicRegister: false, registrationOpen: false, maxUsers: 0,
    })
    assert.equal(previous?.seatNotice, 'closed')
    const frozen = freezeAccountLoginForm(previous, blocked.status, blocked.loginForm)
    const form = freezeAccountLoginForm(frozen, retry.status, retry.loginForm)
    assert.ok(form)
    assert.equal(form.seatNotice, 'none')
    assert.equal(resolveAccountAuthChrome(form).canRegister, true)
  })

  it('joins an in-flight entry check and lets an explicit refresh start a new one', async () => {
    installLocalStorageMock()
    __resetAccountCloudAvailabilityForTests()
    let loads = 0
    let resolveFirst!: (value: AccountCloudConfigProbe) => void
    const first = refreshAccountCloudAvailability({
      load: () => {
        loads += 1
        return new Promise<AccountCloudConfigProbe>((resolve) => {
          resolveFirst = resolve
        })
      },
    })
    const joined = refreshAccountCloudAvailability({
      load: async () => {
        loads += 1
        return { accountCloudAvailable: true }
      },
    })
    assert.equal(loads, 1)
    let forcedFresh: { fresh?: boolean } | undefined
    const forced = refreshAccountCloudAvailability({
      force: true,
      load: async (options) => {
        loads += 1
        forcedFresh = options
        return { accountCloudAvailable: true }
      },
    })
    assert.equal(loads, 2)
    resolveFirst({ accountCloudAvailable: false })
    const [a, b, c] = await Promise.all([first, joined, forced])
    assert.equal(loads, 2)
    assert.equal(forcedFresh?.fresh, true)
    assert.notEqual(a.status, 'unavailable')
    assert.notEqual(b.status, 'unavailable')
    assert.equal(c.status, 'available')
    assert.equal(getAccountCloudAvailability().status, 'available')
  })

  it('joins a second forced check while the first is still in flight', async () => {
    installLocalStorageMock()
    __resetAccountCloudAvailabilityForTests()
    let loads = 0
    let resolveFirst!: (value: AccountCloudConfigProbe) => void
    const first = refreshAccountCloudAvailability({
      force: true,
      load: () => {
        loads += 1
        return new Promise<AccountCloudConfigProbe>((resolve) => {
          resolveFirst = resolve
        })
      },
    })
    const second = refreshAccountCloudAvailability({
      force: true,
      load: async () => {
        loads += 1
        return { accountCloudAvailable: false }
      },
    })
    assert.equal(loads, 1)
    resolveFirst({ accountCloudAvailable: true })
    const [a, b] = await Promise.all([first, second])
    assert.equal(loads, 1)
    assert.equal(a.status, 'available')
    assert.equal(b.status, 'available')
  })
})
