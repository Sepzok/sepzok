import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  DEFAULT_HOST_UI_MOTION,
  HOST_UI_MOTION_DURATION_MS,
  HOST_UI_MOTION_KEY,
  applyHostUiMotionToDocument,
  hostUiMotionDurationMs,
  isHostUiMotionSpeed,
  loadHostUiMotion,
  resolveHostLauncherTransitionMs,
  saveHostUiMotion,
} from './hostUiMotion.ts'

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

function installDocumentMock() {
  const dataset: Record<string, string> = {}
  Object.defineProperty(globalThis, 'document', {
    value: { documentElement: { dataset } },
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, 'window', {
    value: {
      dispatchEvent() {},
      addEventListener() {},
      removeEventListener() {},
    },
    configurable: true,
    writable: true,
  })
  return dataset
}

afterEach(() => {
  memory.clear()
  delete (globalThis as { document?: unknown }).document
  delete (globalThis as { window?: unknown }).window
})

describe('hostUiMotion', () => {
  it('defaults to standard and round-trips save/load', () => {
    installLocalStorageMock()
    assert.equal(loadHostUiMotion(), DEFAULT_HOST_UI_MOTION)
    assert.equal(DEFAULT_HOST_UI_MOTION, 'standard')
    saveHostUiMotion('fast')
    assert.equal(loadHostUiMotion(), 'fast')
    assert.equal(localStorage.getItem(HOST_UI_MOTION_KEY), 'fast')
    saveHostUiMotion('slow')
    assert.equal(loadHostUiMotion(), 'slow')
    saveHostUiMotion('off')
    assert.equal(loadHostUiMotion(), 'off')
  })

  it('rejects unknown speeds and falls back on bad storage', () => {
    installLocalStorageMock()
    assert.equal(isHostUiMotionSpeed('standard'), true)
    assert.equal(isHostUiMotionSpeed('turbo'), false)
    assert.throws(() => saveHostUiMotion('turbo' as 'fast'), /无效切换动画速度/)
    localStorage.setItem(HOST_UI_MOTION_KEY, 'turbo')
    assert.equal(loadHostUiMotion(), DEFAULT_HOST_UI_MOTION)
  })

  it('exposes the duration table and reduced-motion override', () => {
    assert.equal(HOST_UI_MOTION_DURATION_MS.off, 0)
    assert.equal(HOST_UI_MOTION_DURATION_MS.fast, 180)
    assert.equal(HOST_UI_MOTION_DURATION_MS.standard, 320)
    assert.equal(HOST_UI_MOTION_DURATION_MS.slow, 640)
    assert.equal(hostUiMotionDurationMs('fast'), 180)
    assert.equal(
      resolveHostLauncherTransitionMs({ speed: 'slow', reducedMotion: false }),
      640,
    )
    assert.equal(
      resolveHostLauncherTransitionMs({ speed: 'slow', reducedMotion: true }),
      0,
    )
  })

  it('writes data-host-ui-motion on the document element', () => {
    installLocalStorageMock()
    const dataset = installDocumentMock()
    applyHostUiMotionToDocument('fast')
    assert.equal(dataset.hostUiMotion, 'fast')
    saveHostUiMotion('off')
    assert.equal(dataset.hostUiMotion, 'off')
  })
})
