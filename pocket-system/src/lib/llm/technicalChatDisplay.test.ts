import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  isTechnicalChatEnabled,
  setTechnicalChatEnabled,
  subscribeTechnicalChat,
} from './technicalChatDisplay.ts'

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

describe('technicalChatDisplay', () => {
  it('defaults off', () => {
    assert.equal(isTechnicalChatEnabled(), false)
  })

  it('persists opt-in and notifies subscribers', () => {
    let n = 0
    const unsub = subscribeTechnicalChat(() => {
      n += 1
    })
    setTechnicalChatEnabled(true)
    assert.equal(isTechnicalChatEnabled(), true)
    assert.equal(localStorage.getItem('sepzok.dev.technicalChat'), '1')
    assert.equal(n, 1)
    setTechnicalChatEnabled(false)
    assert.equal(isTechnicalChatEnabled(), false)
    assert.equal(localStorage.getItem('sepzok.dev.technicalChat'), null)
    assert.equal(n, 2)
    unsub()
  })
})
