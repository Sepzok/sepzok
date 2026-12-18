import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { getOrCreateDeviceId } from './deviceId.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key) {
      memory.delete(key)
    },
    setItem(key, value) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('deviceId', () => {
  afterEach(() => {
    memory.clear()
  })

  it('persists a stable id', () => {
    installLocalStorageMock()
    const a = getOrCreateDeviceId()
    const b = getOrCreateDeviceId()
    assert.equal(a, b)
    assert.ok(a.length >= 16)
  })
})
