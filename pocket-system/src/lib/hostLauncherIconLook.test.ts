import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import {
  DEFAULT_LAUNCHER_ICON_LOOK,
  HOST_LAUNCHER_ICON_LOOK_KEY,
  LAUNCHER_ICON_LOOK_RANGE,
  isDefaultLauncherIconLook,
  isLauncherIconLook,
  launcherIconLookCssVars,
  launcherIconLookSignature,
  loadLauncherIconLook,
  normalizeLauncherIconLookValue,
  resetLauncherIconLook,
  saveLauncherIconLook,
} from './hostLauncherIconLook.ts'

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

describe('hostLauncherIconLook', () => {
  it('ships the B look as default and the defaults sit inside the ranges', () => {
    assert.deepEqual(DEFAULT_LAUNCHER_ICON_LOOK, {
      glyphScale: 0.82,
      strokeWidth: 2,
      shadow: 1,
    })
    assert.equal(isLauncherIconLook(DEFAULT_LAUNCHER_ICON_LOOK), true)
    assert.equal(isDefaultLauncherIconLook({ ...DEFAULT_LAUNCHER_ICON_LOOK }), true)
  })

  it('persists a saved look and resets to the default', () => {
    installLocalStorageMock()
    assert.deepEqual(loadLauncherIconLook(), DEFAULT_LAUNCHER_ICON_LOOK)
    const saved = saveLauncherIconLook({
      glyphScale: 0.7,
      strokeWidth: 1.5,
      shadow: 0.4,
    })
    assert.deepEqual(loadLauncherIconLook(), saved)
    assert.equal(isDefaultLauncherIconLook(saved), false)
    resetLauncherIconLook()
    assert.deepEqual(loadLauncherIconLook(), DEFAULT_LAUNCHER_ICON_LOOK)
  })

  it('hands back the same frozen look until the stored value changes', () => {
    installLocalStorageMock()
    const a = loadLauncherIconLook()
    assert.equal(loadLauncherIconLook(), a)
    assert.equal(Object.isFrozen(a), true)
    saveLauncherIconLook({ glyphScale: 0.9, strokeWidth: 2, shadow: 1 })
    const b = loadLauncherIconLook()
    assert.notEqual(b, a)
    assert.equal(loadLauncherIconLook(), b)
  })

  it('snaps to slider steps and rejects out-of-range values', () => {
    installLocalStorageMock()
    assert.equal(normalizeLauncherIconLookValue('strokeWidth', 1.6), 1.5)
    assert.equal(normalizeLauncherIconLookValue('glyphScale', 0.8149), 0.82)
    assert.throws(
      () => normalizeLauncherIconLookValue('glyphScale', 0.3),
      /无效图标外观/,
    )
    assert.throws(
      () => normalizeLauncherIconLookValue('shadow', Number.NaN),
      /无效图标外观/,
    )
    assert.throws(
      () =>
        saveLauncherIconLook({ glyphScale: 1.4, strokeWidth: 2, shadow: 1 }),
      /无效图标外观/,
    )
  })

  it('reads the factory look for corrupt or out-of-range stored values', () => {
    installLocalStorageMock()
    memory.set(HOST_LAUNCHER_ICON_LOOK_KEY, '{not json')
    assert.deepEqual(loadLauncherIconLook(), DEFAULT_LAUNCHER_ICON_LOOK)
    memory.set(
      HOST_LAUNCHER_ICON_LOOK_KEY,
      JSON.stringify({ glyphScale: 9, strokeWidth: 2, shadow: 1 }),
    )
    assert.deepEqual(loadLauncherIconLook(), DEFAULT_LAUNCHER_ICON_LOOK)
    memory.set(HOST_LAUNCHER_ICON_LOOK_KEY, JSON.stringify({ glyphScale: 0.8 }))
    assert.deepEqual(loadLauncherIconLook(), DEFAULT_LAUNCHER_ICON_LOOK)
  })

  it('maps the look to the css variables and a cache signature', () => {
    assert.deepEqual(launcherIconLookCssVars(DEFAULT_LAUNCHER_ICON_LOOK), {
      '--icon-glyph-scale': '82%',
      '--icon-shadow-k': '1',
    })
    const a = launcherIconLookSignature(DEFAULT_LAUNCHER_ICON_LOOK)
    const b = launcherIconLookSignature({
      ...DEFAULT_LAUNCHER_ICON_LOOK,
      strokeWidth: 2.5,
    })
    const c = launcherIconLookSignature({
      ...DEFAULT_LAUNCHER_ICON_LOOK,
      shadow: 0.3,
    })
    assert.notEqual(a, b)
    assert.equal(a, c, 'shadow is css only and must not rebake bitmaps')
  })

  it('boots the saved look before first render', () => {
    const main = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8')
    assert.match(main, /installLauncherIconLookRuntime\(\)/)
  })

  it('keeps the css token defaults equal to the shipped look', () => {
    const css = readFileSync(
      new URL('../styles/glass-tokens.css', import.meta.url),
      'utf8',
    )
    const scale = css.match(/--icon-glyph-scale:\s*(\d+)%/)
    const shadow = css.match(/--icon-shadow-k:\s*([\d.]+)/)
    assert.ok(scale && shadow, 'glass-tokens.css must define the icon look tokens')
    assert.equal(Number(scale![1]) / 100, DEFAULT_LAUNCHER_ICON_LOOK.glyphScale)
    assert.equal(Number(shadow![1]), DEFAULT_LAUNCHER_ICON_LOOK.shadow)
    assert.match(css, /--icon-radius:\s*26%/)
    for (const key of Object.keys(LAUNCHER_ICON_LOOK_RANGE)) {
      assert.ok(key in DEFAULT_LAUNCHER_ICON_LOOK)
    }
  })
})
