import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  clearExperienceMode,
  enterExperienceMode,
  isExperienceMode,
} from './experienceMode.ts'

const store = new Map<string, string>()

function installStorage(): void {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? (store.get(key) as string) : null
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

describe('experience mode', () => {
  beforeEach(() => {
    store.clear()
    installStorage()
  })

  it('remembers that the pack was not agreed to', () => {
    assert.equal(isExperienceMode(), false)
    enterExperienceMode()
    assert.equal(isExperienceMode(), true)
    clearExperienceMode()
    assert.equal(isExperienceMode(), false)
  })

  it('survives storage being unavailable', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: undefined,
    })
    assert.equal(isExperienceMode(), false)
    assert.doesNotThrow(() => enterExperienceMode())
    assert.doesNotThrow(() => clearExperienceMode())
  })
})
