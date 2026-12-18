import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { HOST_LAUNCHER_ICON_LOOK_KEY } from '../hostLauncherIconLook.ts'
import { hostStorageSet } from '../hostStorage.ts'
import { renderAppIconSvg } from './catalog.ts'
import {
  appIconMaskSrc,
  resetAppIconMaskUrlCacheForTests,
} from './iconMaskUrl.ts'
import { iconPngCacheKey } from './listBitmap.ts'
import { resetIconBitmapForTests } from './listBitmap.ts'

const calendar = {
  kind: 'catalog' as const,
  id: 'calendar',
  color: '#f0f5f2',
  background: '#1d3a2d',
}

const LEGACY_CALENDAR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1d3a2d"/><g transform="translate(4 4)" fill="none" stroke="#f0f5f2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></g></svg>'

const storageMemory = new Map<string, string>()

function installLocalStorageMock(): void {
  const store: Storage = {
    get length() {
      return storageMemory.size
    },
    clear() {
      storageMemory.clear()
    },
    getItem(key: string) {
      return storageMemory.has(key) ? storageMemory.get(key)! : null
    },
    key(index: number) {
      return [...storageMemory.keys()][index] ?? null
    },
    removeItem(key: string) {
      storageMemory.delete(key)
    },
    setItem(key: string, value: string) {
      storageMemory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

before(() => {
  setLocaleForTests('zh-CN')
})

afterEach(() => {
  resetAppIconMaskUrlCacheForTests()
  resetIconBitmapForTests()
  storageMemory.clear()
})

describe('launcher icon look rendering', () => {
  it('keeps renderAppIconSvg byte-stable without look', () => {
    assert.equal(renderAppIconSvg(calendar), LEGACY_CALENDAR_SVG)
    assert.equal(
      renderAppIconSvg({ kind: 'catalog', id: 'home' }),
      renderAppIconSvg({ kind: 'catalog', id: 'home' }, {}),
    )
  })

  it('bakes glyph scale and stroke width when look is passed', () => {
    const svg = renderAppIconSvg(calendar, {
      look: { glyphScale: 0.82, strokeWidth: 2.5 },
    })
    assert.match(svg, /stroke-width="2\.5"/)
    assert.match(
      svg,
      /transform="translate\(16 16\) scale\(0\.82\) translate\(-12 -12\)"/,
    )
  })

  it('appIconMaskSrc uses static file at default stroke and caches custom masks', () => {
    const staticUrl = appIconMaskSrc('calendar', 2)
    assert.match(staticUrl, /\/app-icons\/calendar\.svg/)
    const custom = appIconMaskSrc('calendar', 2.5)
    assert.match(custom, /^data:image\/svg\+xml/)
    assert.match(decodeURIComponent(custom), /stroke-width="2\.5"/)
    assert.equal(appIconMaskSrc('calendar', 2.5), custom)
  })

  it('iconPngCacheKey tracks glyph look but not shadow alone', () => {
    installLocalStorageMock()
    const base = iconPngCacheKey(calendar)
    hostStorageSet(
      HOST_LAUNCHER_ICON_LOOK_KEY,
      JSON.stringify({ glyphScale: 0.9, strokeWidth: 2, shadow: 1 }),
    )
    assert.notEqual(iconPngCacheKey(calendar), base)
    const afterScale = iconPngCacheKey(calendar)
    hostStorageSet(
      HOST_LAUNCHER_ICON_LOOK_KEY,
      JSON.stringify({ glyphScale: 0.9, strokeWidth: 2, shadow: 0.2 }),
    )
    assert.equal(iconPngCacheKey(calendar), afterScale)
    hostStorageSet(
      HOST_LAUNCHER_ICON_LOOK_KEY,
      JSON.stringify({ glyphScale: 0.9, strokeWidth: 2.5, shadow: 0.2 }),
    )
    assert.notEqual(iconPngCacheKey(calendar), afterScale)
  })
})