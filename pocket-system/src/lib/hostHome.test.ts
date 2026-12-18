import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { HOST_HOME_KEY, loadHostHomeMode, saveHostHomeMode } from './hostHome.ts'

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

describe('hostHome', () => {
  it('defaults to list and persists preset', () => {
    installLocalStorageMock()
    memory.delete(HOST_HOME_KEY)
    assert.equal(loadHostHomeMode(), 'list')
    saveHostHomeMode('preset')
    assert.equal(loadHostHomeMode(), 'preset')
    saveHostHomeMode('list')
    assert.equal(loadHostHomeMode(), 'list')
  })
})
