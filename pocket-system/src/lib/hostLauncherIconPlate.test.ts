import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  DEFAULT_LAUNCHER_ICON_PLATE,
  HOST_LAUNCHER_ICON_PLATE_KEY,
  isLauncherIconPlateMode,
  loadLauncherIconPlate,
  saveLauncherIconPlate,
} from './hostLauncherIconPlate.ts'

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

describe('hostLauncherIconPlate', () => {
  it('defaults to app and persists app/transparent', () => {
    installLocalStorageMock()
    memory.delete(HOST_LAUNCHER_ICON_PLATE_KEY)
    assert.equal(DEFAULT_LAUNCHER_ICON_PLATE, 'app')
    assert.equal(loadLauncherIconPlate(), DEFAULT_LAUNCHER_ICON_PLATE)
    saveLauncherIconPlate('transparent')
    assert.equal(loadLauncherIconPlate(), 'transparent')
    saveLauncherIconPlate('app')
    assert.equal(loadLauncherIconPlate(), 'app')
  })

  it('falls back to default on invalid stored values', () => {
    installLocalStorageMock()
    memory.set(HOST_LAUNCHER_ICON_PLATE_KEY, 'glass')
    assert.equal(loadLauncherIconPlate(), DEFAULT_LAUNCHER_ICON_PLATE)
    memory.set(HOST_LAUNCHER_ICON_PLATE_KEY, '')
    assert.equal(loadLauncherIconPlate(), DEFAULT_LAUNCHER_ICON_PLATE)
  })

  it('validates mode helpers', () => {
    assert.equal(isLauncherIconPlateMode('app'), true)
    assert.equal(isLauncherIconPlateMode('transparent'), true)
    assert.equal(isLauncherIconPlateMode('glass'), false)
    assert.throws(
      () => saveLauncherIconPlate('glass' as 'app'),
      /无效图标背景/,
    )
  })
})
