import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  HOST_STORAGE_CURRENT_PREFIX,
  HOST_STORAGE_PREV_PREFIX,
  hostStorageGet,
  hostStorageRemove,
  hostStorageSet,
  listHostStorageKeys,
} from './hostStorage.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return store.size
      },
      key(index: number) {
        return [...store.keys()][index] ?? null
      },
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

describe('hostStorage', () => {
  it('writes only sepzok.* and prefers the new key', () => {
    hostStorageSet('sepzok.skin.v1', 'plain')
    assert.equal(HOST_STORAGE_CURRENT_PREFIX, 'sepzok.')
    assert.equal(HOST_STORAGE_PREV_PREFIX, 'sepzod.')
    assert.equal(localStorage.getItem('sepzok.skin.v1'), 'plain')
    assert.equal(localStorage.getItem('sepzod.skin.v1'), null)
    assert.equal(hostStorageGet('sepzok.skin.v1'), 'plain')
    assert.equal(hostStorageGet('sepzod.skin.v1'), 'plain')
  })

  it('migrates sepzod.* leftover to sepzok.* and deletes leftover', () => {
    mockLocalStorage({ 'sepzod.hostAppearance.v1': 'dark' })
    assert.equal(hostStorageGet('sepzok.hostAppearance.v1'), 'dark')
    assert.equal(localStorage.getItem('sepzok.hostAppearance.v1'), 'dark')
    assert.equal(localStorage.getItem('sepzod.hostAppearance.v1'), null)
  })

  it('does not read pocket/zaoget/suyzoy leftovers', () => {
    mockLocalStorage({
      'pocket.hostAppearance.v1': 'dark',
      'zaoget.hostAppearance.v1': 'system',
      'suyzoy.hostAppearance.v1': 'suy',
    })
    assert.equal(hostStorageGet('sepzok.hostAppearance.v1'), null)
  })

  it('prefers current over leftover without deleting leftover when current exists', () => {
    mockLocalStorage({
      'sepzok.hostAppearance.v1': 'light',
      'sepzod.hostAppearance.v1': 'dark',
    })
    assert.equal(hostStorageGet('sepzok.hostAppearance.v1'), 'light')
    assert.equal(localStorage.getItem('sepzod.hostAppearance.v1'), 'dark')
  })

  it('remove drops the current key and leftover', () => {
    mockLocalStorage({
      'sepzok.debug.shell': '1',
      'sepzod.debug.shell': '1',
    })
    hostStorageRemove('sepzok.debug.shell')
    assert.equal(localStorage.getItem('sepzok.debug.shell'), null)
    assert.equal(localStorage.getItem('sepzod.debug.shell'), null)
    assert.equal(hostStorageGet('sepzok.debug.shell'), null)
  })

  it('lists current and prev prefixes only', () => {
    mockLocalStorage({
      'sepzok.layout.v1': 'a',
      'sepzod.layout.v1': 'c',
      'zaoget.skin.v1': 'hum',
      'pocket.inviteGate.v1': 'ok',
      unrelated: 'x',
    })
    assert.deepEqual(listHostStorageKeys().sort(), [
      'sepzod.layout.v1',
      'sepzok.layout.v1',
    ])
  })
})
