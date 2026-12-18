import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  DEVELOPER_MODE_EVENT,
  DEVELOPER_MODE_STORAGE_KEY,
  developerModeOn,
  setDeveloperMode,
  subscribeDeveloperMode,
} from './developerMode.ts'

const store = new Map<string, string>()
const realWindow = (globalThis as { window?: unknown }).window

beforeEach(() => {
  store.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v))
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    },
  })
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: new EventTarget(),
  })
})

afterEach(() => {
  store.clear()
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: realWindow,
  })
})

describe('developerMode store', () => {
  it('is off by default', () => {
    assert.equal(developerModeOn(), false)
  })

  it('reads back what was set and clears on off', () => {
    setDeveloperMode(true)
    assert.equal(developerModeOn(), true)
    assert.equal(store.get(DEVELOPER_MODE_STORAGE_KEY), '1')
    setDeveloperMode(false)
    assert.equal(developerModeOn(), false)
    assert.equal(store.has(DEVELOPER_MODE_STORAGE_KEY), false)
  })

  it('notifies subscribers on change and stops after unsubscribe', () => {
    let calls = 0
    const off = subscribeDeveloperMode(() => {
      calls += 1
    })
    setDeveloperMode(true)
    assert.equal(calls, 1)
    window.dispatchEvent(new CustomEvent(DEVELOPER_MODE_EVENT))
    assert.equal(calls, 2)
    off()
    setDeveloperMode(false)
    assert.equal(calls, 2)
  })
})
