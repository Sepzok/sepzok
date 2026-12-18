import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  DEFAULT_SKIN_ID,
  SKIN_CATALOG,
  SKIN_STORAGE_KEY,
  applySkin,
  isSkinId,
  loadSkinId,
  saveSkinId,
  setSkinId,
  skinIdFromHomeAppId,
  skinIdFromHomePreset,
} from './skin.ts'

const originalLocalStorage = globalThis.localStorage
const originalDocument = globalThis.document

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
  return { root, meta, attrs, style }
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
})

describe('isSkinId', () => {
  it('accepts builtin catalog ids and user_ prefix', () => {
    assert.equal(isSkinId('hum'), true)
    assert.equal(isSkinId('terminal'), true)
    assert.equal(isSkinId('terminal-dark'), true)
    assert.equal(isSkinId('user_reference_skin'), true)
    assert.equal(isSkinId('dark'), false)
    assert.equal(isSkinId('user_'), false)
    assert.equal(isSkinId(null), false)
  })
})

describe('SKIN_CATALOG', () => {
  it('covers builtin skins including plain and terminal families', () => {
    assert.equal(SKIN_CATALOG.length, 9)
    assert.ok(SKIN_CATALOG.find((s) => s.id === 'plain'))
    assert.ok(SKIN_CATALOG.find((s) => s.id === 'plain-dark'))
    assert.ok(SKIN_CATALOG.find((s) => s.id === 'cobalt'))
    assert.ok(SKIN_CATALOG.find((s) => s.id === 'cobalt-dark'))
    const terminal = SKIN_CATALOG.find((s) => s.id === 'terminal')
    assert.ok(terminal)
    assert.equal(terminal!.homePresetId, 'home-v5')
    assert.equal(terminal!.homeAppId, 'sepzok-home-v5')
    const dark = SKIN_CATALOG.find((s) => s.id === 'terminal-dark')
    assert.ok(dark)
    assert.equal(dark!.homePresetId, 'home-v6')
    assert.equal(dark!.colorScheme, 'dark')
  })
})

describe('skinIdFromHomePreset / homeAppId', () => {
  it('maps presets and app ids', () => {
    assert.equal(skinIdFromHomePreset('home-v4'), 'bloom')
    assert.equal(skinIdFromHomePreset('home-v5'), 'terminal')
    assert.equal(skinIdFromHomePreset('home-v6'), 'terminal-dark')
    assert.equal(skinIdFromHomeAppId('pocket-home-v2'), 'cobalt')
    assert.equal(skinIdFromHomeAppId('pocket-home-v6'), 'terminal-dark')
    assert.equal(skinIdFromHomeAppId(null), undefined)
  })
})

describe('loadSkinId', () => {
  it('defaults to cobalt (logo brand) when empty', () => {
    mockLocalStorage()
    assert.equal(DEFAULT_SKIN_ID, 'cobalt')
    assert.equal(loadSkinId(), DEFAULT_SKIN_ID)
  })

  it('reads stored skin', () => {
    mockLocalStorage({ [SKIN_STORAGE_KEY]: 'cobalt' })
    assert.equal(loadSkinId(), 'cobalt')
  })

  it('migrates from active home app id', () => {
    mockLocalStorage({ 'sepzok.activeHomeAppId': 'sepzok-home-v4' })
    assert.equal(loadSkinId(), 'bloom')
  })

  it('does not treat legacy theme.v1 as a skin (appearance owns dark)', () => {
    mockLocalStorage({ 'pocket.theme.v1': 'dark' })
    assert.equal(loadSkinId(), 'cobalt')
  })

  it('falls back to cobalt on corrupt data', () => {
    mockLocalStorage({ [SKIN_STORAGE_KEY]: '{not-json' })
    assert.equal(loadSkinId(), 'cobalt')
  })
})

describe('save/apply/setSkinId', () => {
  it('persists and applies data-skin + theme-color', () => {
    const store = mockLocalStorage()
    const { root, attrs, style } = mockDocument()

    saveSkinId('bloom')
    assert.equal(store.get(SKIN_STORAGE_KEY), 'bloom')

    applySkin('bloom')
    assert.equal(root.dataset.skin, 'bloom')
    assert.equal(root.dataset.theme, undefined)
    assert.equal(style.colorScheme, 'dark')
    assert.equal(attrs.get('meta:content'), '#2a221c')

    setSkinId('terminal-dark')
    assert.equal(store.get(SKIN_STORAGE_KEY), 'terminal-dark')
    assert.equal(root.dataset.skin, 'terminal-dark')
    assert.equal(style.colorScheme, 'dark')
    assert.equal(attrs.get('meta:content'), '#0b1210')
  })
})
