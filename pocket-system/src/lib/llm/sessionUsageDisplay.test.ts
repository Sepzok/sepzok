import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  isSessionUsageDisplayEnabled,
  setSessionUsageDisplayEnabled,
  subscribeSessionUsageDisplay,
} from './sessionUsageDisplay.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

beforeEach(() => {
  mockLocalStorage()
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('sessionUsageDisplay', () => {
  it('defaults off', () => {
    assert.equal(isSessionUsageDisplayEnabled(), false)
  })

  it('persists opt-in and notifies subscribers', () => {
    let n = 0
    const unsub = subscribeSessionUsageDisplay(() => {
      n += 1
    })
    setSessionUsageDisplayEnabled(true)
    assert.equal(isSessionUsageDisplayEnabled(), true)
    assert.equal(localStorage.getItem('sepzok.dev.sessionUsage'), '1')
    assert.equal(n, 1)
    setSessionUsageDisplayEnabled(false)
    assert.equal(isSessionUsageDisplayEnabled(), false)
    assert.equal(localStorage.getItem('sepzok.dev.sessionUsage'), null)
    assert.equal(n, 2)
    unsub()
  })
})
