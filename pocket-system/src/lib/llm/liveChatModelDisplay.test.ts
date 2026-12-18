import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  isLiveChatModelDisplayEnabled,
  setLiveChatModelDisplayEnabled,
  subscribeLiveChatModelDisplay,
} from './liveChatModelDisplay.ts'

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

describe('liveChatModelDisplay', () => {
  it('defaults off', () => {
    assert.equal(isLiveChatModelDisplayEnabled(), false)
  })

  it('persists opt-in and notifies subscribers', () => {
    let n = 0
    const unsub = subscribeLiveChatModelDisplay(() => {
      n += 1
    })
    setLiveChatModelDisplayEnabled(true)
    assert.equal(isLiveChatModelDisplayEnabled(), true)
    assert.equal(localStorage.getItem('sepzok.dev.liveChatModel'), '1')
    assert.equal(n, 1)
    setLiveChatModelDisplayEnabled(false)
    assert.equal(isLiveChatModelDisplayEnabled(), false)
    assert.equal(localStorage.getItem('sepzok.dev.liveChatModel'), null)
    assert.equal(n, 2)
    unsub()
  })
})
