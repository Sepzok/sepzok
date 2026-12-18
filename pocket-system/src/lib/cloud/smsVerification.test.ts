import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  getSmsVerificationId,
  setSmsVerificationId,
} from './smsVerification.ts'

const memory = new Map<string, string>()

function installSessionStorageMock() {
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
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('smsVerification', () => {
  afterEach(() => {
    memory.clear()
  })

  it('round-trips verification id', () => {
    installSessionStorageMock()
    setSmsVerificationId('vid_1')
    assert.equal(getSmsVerificationId(), 'vid_1')
    setSmsVerificationId(null)
    assert.equal(getSmsVerificationId(), null)
  })
})
