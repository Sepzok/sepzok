import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  RECENT_APPS_KEY,
  RECENT_APPS_MAX,
  cycleRecentApp,
  listRecentAppIds,
  pushRecentAppId,
  removeRecentAppId,
} from './recentApps.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
  const api = {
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
    key() {
      return null
    },
    get length() {
      return store.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: api,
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

describe('recentApps', () => {
  it('pushes to front, dedupes, and caps', () => {
    pushRecentAppId('a')
    pushRecentAppId('b')
    pushRecentAppId('a')
    assert.deepEqual(listRecentAppIds(), ['a', 'b'])

    for (let i = 0; i < RECENT_APPS_MAX + 5; i++) {
      pushRecentAppId(`app_${i}`)
    }
    const ids = listRecentAppIds()
    assert.equal(ids.length, RECENT_APPS_MAX)
    assert.equal(ids[0], `app_${RECENT_APPS_MAX + 4}`)
    assert.ok(!ids.includes(RECENT_APPS_KEY))
  })

  it('removes by id', () => {
    pushRecentAppId('x')
    pushRecentAppId('y')
    removeRecentAppId('x')
    assert.deepEqual(listRecentAppIds(), ['y'])
  })

  it('cycles recent apps and wraps', () => {
    const recent = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    assert.equal(cycleRecentApp(recent, 'a', 1), 'b')
    assert.equal(cycleRecentApp(recent, 'c', 1), 'a')
    assert.equal(cycleRecentApp(recent, 'a', -1), 'c')
    assert.equal(cycleRecentApp(recent, undefined, 1), 'a')
    assert.equal(cycleRecentApp([{ id: 'only' }], 'only', 1), null)
    assert.equal(cycleRecentApp([], 'a', 1), null)
  })
})
