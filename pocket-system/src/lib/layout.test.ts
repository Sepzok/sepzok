import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  FREE_APPEARANCE_IDS,
  hasAtomicHomeScene,
  isFreeHomePreset,
  LAYOUT_STORAGE_KEY,
  listFreeAppearanceMetas,
  listMixableLayouts,
  loadLayoutId,
  resolveActiveShellNav,
  selectAppearance,
  setLayoutId,
} from './layout.ts'
import { getActiveHomeAppId, setActiveHomeAppId } from './settings.ts'
import { loadSkinId, SKIN_STORAGE_KEY } from './skin.ts'
import { DEFAULT_SHELL_TABS } from './shellNav.ts'
import { getActiveSceneId, setActiveSceneId } from './scene/activeScene.ts'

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
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      documentElement: {
        dataset: {} as Record<string, string>,
        style,
      },
      querySelector(selector: string) {
        if (selector === 'meta[name="theme-color"]') return meta
        return null
      },
      getElementById() {
        return null
      },
      head: {
        appendChild() {},
      },
      createElement() {
        return { textContent: '', id: '' }
      },
    },
  })
}

function mockWindow() {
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

describe('layout catalog', () => {
  it('exposes all six layouts as mixable', () => {
    const mix = listMixableLayouts()
    assert.equal(mix.length, 7)
    assert.deepEqual(
      mix.map((l) => l.homePluginId),
      [
        'home-in-use',
        'home-v1',
        'home-v2',
        'home-v3',
        'home-v4',
        'home-v5',
        'home-v6',
      ],
    )
  })

  it('lists all builtin appearances as free-mix', () => {
    const free = listFreeAppearanceMetas().filter((m) => m.kind === 'builtin')
    assert.deepEqual(
      free.map((m) => m.id).sort(),
      [...FREE_APPEARANCE_IDS].sort(),
    )
    assert.deepEqual(
      [...FREE_APPEARANCE_IDS].sort(),
      [
        'bloom',
        'cobalt',
        'cobalt-dark',
        'editorial',
        'hum',
        'plain',
        'plain-dark',
        'terminal',
        'terminal-dark',
      ],
    )
  })

  it('keeps layout-only vs atomic-seed presets distinct', () => {
    assert.equal(isFreeHomePreset('home-v1'), true)
    assert.equal(isFreeHomePreset('home-v3'), true)
    assert.equal(isFreeHomePreset('home-v5'), true)
    assert.equal(isFreeHomePreset('home-v2'), false)
    assert.equal(isFreeHomePreset('home-v4'), false)
    assert.equal(isFreeHomePreset('home-v6'), false)
    assert.equal(hasAtomicHomeScene('home-v2'), true)
    assert.equal(hasAtomicHomeScene('home-v1'), false)
  })

  it('resolves shell nav from layout (defaults)', () => {
    mockLocalStorage({ [LAYOUT_STORAGE_KEY]: 'layout-home-v1' })
    const nav = resolveActiveShellNav()
    assert.equal(nav.tabs.length, DEFAULT_SHELL_TABS.length)
    assert.deepEqual(
      nav.tabs.map((t) => t.type),
      ['library', 'discover', 'settings'],
    )
  })
})

describe('selectAppearance free-mix', () => {
  it('clears atomic scene and keeps home', async () => {
    mockLocalStorage({
      [SKIN_STORAGE_KEY]: 'hum',
      'pocket.activeHomeAppId': 'pocket-home-v1',
      'pocket.activeSceneId.v1': 'scene_atomic',
      [LAYOUT_STORAGE_KEY]: 'layout-home-v1',
    })
    mockDocument()
    mockWindow()
    setActiveHomeAppId('pocket-home-v1')
    setActiveSceneId('scene_atomic')

    await selectAppearance('editorial')

    assert.equal(loadSkinId(), 'editorial')
    assert.equal(getActiveHomeAppId(), 'sepzok-home-v1')
    assert.equal(getActiveSceneId(), null)
  })

  it('allows former bundled skins without changing home', async () => {
    mockLocalStorage({
      [SKIN_STORAGE_KEY]: 'hum',
      'pocket.activeHomeAppId': 'pocket-home-v1',
      'pocket.activeSceneId.v1': 'scene_atomic',
      [LAYOUT_STORAGE_KEY]: 'layout-home-v1',
    })
    mockDocument()
    mockWindow()
    setActiveHomeAppId('pocket-home-v1')
    setActiveSceneId('scene_atomic')

    await selectAppearance('cobalt')

    assert.equal(loadSkinId(), 'cobalt')
    assert.equal(getActiveHomeAppId(), 'sepzok-home-v1')
    assert.equal(getActiveSceneId(), null)
  })

  it('setLayoutId persists and loadLayoutId reads', () => {
    mockLocalStorage({})
    mockWindow()
    setLayoutId('layout-home-v5')
    assert.equal(loadLayoutId(), 'layout-home-v5')
  })
})
