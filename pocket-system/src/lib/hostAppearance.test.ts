import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  DEFAULT_HOST_APPEARANCE,
  HOST_APPEARANCE_KEY,
  HOST_TAB_ACCENT_DARK,
  HOST_TAB_ACCENT_LIGHT,
  HOST_THEME_DARK,
  HOST_THEME_LIGHT,
  isHostAppearance,
  loadHostAppearance,
  resolveHostColorScheme,
  saveHostAppearance,
  themeColorForScheme,
} from './hostAppearance.ts'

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

const originalLocation = (globalThis as { location?: Location }).location
const originalWindow = (globalThis as { window?: unknown }).window

afterEach(() => {
  memory.clear()
  if (originalLocation) {
    Object.defineProperty(globalThis, 'location', {
      value: originalLocation,
      configurable: true,
    })
  } else {
    delete (globalThis as { location?: unknown }).location
  }
  if (originalWindow) {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
    })
  } else {
    delete (globalThis as { window?: unknown }).window
  }
})

function mockSystemProbe(opts: {
  hostname: string
  matchMediaDark?: boolean
  androidScheme?: string
  iosScheme?: string
}) {
  Object.defineProperty(globalThis, 'location', {
    value: { hostname: opts.hostname },
    configurable: true,
  })
  const windowMock = {
    SepzokAndroid:
      opts.androidScheme === undefined
        ? undefined
        : {
            systemColorScheme: () => opts.androidScheme,
          },
    SepzokIos:
      opts.iosScheme === undefined
        ? undefined
        : {
            systemColorScheme: () => opts.iosScheme,
          },
    matchMedia: (query: string) => ({
      matches: Boolean(opts.matchMediaDark) && query.includes('prefers-color-scheme: dark'),
      addEventListener() {},
      removeEventListener() {},
    }),
  }
  Object.defineProperty(globalThis, 'window', {
    value: windowMock,
    configurable: true,
  })
}

describe('hostAppearance', () => {
  it('defaults to light and persists light/dark/system', () => {
    installLocalStorageMock()
    memory.delete(HOST_APPEARANCE_KEY)
    assert.equal(DEFAULT_HOST_APPEARANCE, 'light')
    assert.equal(loadHostAppearance(), DEFAULT_HOST_APPEARANCE)
    saveHostAppearance('dark')
    assert.equal(loadHostAppearance(), 'dark')
    saveHostAppearance('light')
    assert.equal(loadHostAppearance(), 'light')
    saveHostAppearance('system')
    assert.equal(loadHostAppearance(), 'system')
  })

  it('migrates sepzok.theme.v1 and ignores pocket.theme.v1', () => {
    installLocalStorageMock()
    memory.set('pocket.theme.v1', 'dark')
    assert.equal(loadHostAppearance(), 'light')
    memory.delete('pocket.theme.v1')
    memory.set('sepzok.theme.v1', 'dark')
    assert.equal(loadHostAppearance(), 'dark')
    memory.set('sepzok.theme.v1', 'light')
    assert.equal(loadHostAppearance(), 'light')
    memory.set(HOST_APPEARANCE_KEY, 'system')
    assert.equal(loadHostAppearance(), 'system')
  })

  it('resolves explicit modes without reading the system preference', () => {
    assert.equal(resolveHostColorScheme('light'), 'light')
    assert.equal(resolveHostColorScheme('dark'), 'dark')
    assert.equal(themeColorForScheme('light'), HOST_THEME_LIGHT)
    assert.equal(themeColorForScheme('dark'), HOST_THEME_DARK)
    assert.equal(HOST_TAB_ACCENT_LIGHT, '#5c3a24')
    assert.equal(HOST_TAB_ACCENT_DARK, '#fde4bf')
  })

  it('follow-system on Android uses native phone setting, not WebView matchMedia', () => {
    mockSystemProbe({
      hostname: 'appassets.androidplatform.net',
      matchMediaDark: true,
      androidScheme: 'light',
    })
    assert.equal(resolveHostColorScheme('system'), 'light')
    mockSystemProbe({
      hostname: 'appassets.androidplatform.net',
      matchMediaDark: false,
      androidScheme: 'dark',
    })
    assert.equal(resolveHostColorScheme('system'), 'dark')
  })

  it('follow-system on old Android APK ignores dark WebView matchMedia', () => {
    mockSystemProbe({
      hostname: 'appassets.androidplatform.net',
      matchMediaDark: true,
    })
    assert.equal(resolveHostColorScheme('system'), 'light')
  })

  it('follow-system on the web still uses matchMedia', () => {
    mockSystemProbe({
      hostname: 'localhost',
      matchMediaDark: true,
    })
    assert.equal(resolveHostColorScheme('system'), 'dark')
    mockSystemProbe({
      hostname: 'localhost',
      matchMediaDark: false,
    })
    assert.equal(resolveHostColorScheme('system'), 'light')
  })

  it('rejects unknown ids', () => {
    assert.equal(isHostAppearance('light'), true)
    assert.equal(isHostAppearance('auto'), false)
    installLocalStorageMock()
    assert.throws(() => saveHostAppearance('auto' as 'light'), /无效显示模式/)
  })
})
