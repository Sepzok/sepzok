import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { activateSkin } from './activateSkin.ts'
import { getActiveHomeAppId, setActiveHomeAppId } from './settings.ts'
import { loadSkinId, SKIN_STORAGE_KEY } from './skin.ts'

const originalLocalStorage = globalThis.localStorage
const originalDocument = globalThis.document
const originalWindow = globalThis.window

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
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
  return store
}

function mockDocument() {
  const attrs = new Map<string, string>()
  const style: { colorScheme: string } = { colorScheme: '' }
  const meta = {
    getAttribute(name: string) {
      return attrs.get(`meta:${name}`) ?? null
    },
    setAttribute(name: string, value: string) {
      attrs.set(`meta:${name}`, value)
    },
  }
  const root = {
    dataset: {} as Record<string, string>,
    style,
  }
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      documentElement: root,
      querySelector(selector: string) {
        if (selector === 'meta[name="theme-color"]') return meta
        return null
      },
    },
  })
}

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: originalDocument,
  })
  if (originalWindow === undefined) {
    delete globalThis.window
  } else {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    })
  }
})

describe('activateSkin chrome-only (low-level)', () => {
  it('changes skin only — keeps active home and scene id', async () => {
    const store = mockLocalStorage({
      [SKIN_STORAGE_KEY]: 'hum',
      'pocket.activeHomeAppId': 'pocket-home-v1',
      'pocket.activeSceneId.v1': 'scene_keep',
    })
    mockDocument()
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        dispatchEvent() {
          return true
        },
        addEventListener() {},
        removeEventListener() {},
      },
    })
    setActiveHomeAppId('pocket-home-v1')

    await activateSkin('cobalt')

    assert.equal(loadSkinId(), 'cobalt')
    assert.equal(getActiveHomeAppId(), 'sepzok-home-v1')
    assert.equal(store.get('pocket.activeSceneId.v1'), 'scene_keep')
  })
})
