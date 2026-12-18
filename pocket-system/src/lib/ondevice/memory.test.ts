import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  canUseOnDeviceMemoryBridge,
  hasLoadedOnDeviceModels,
} from './memory.ts'
import {
  loadOnDeviceMemoryPrefs,
  normalizeOnDeviceMemoryPrefs,
  saveOnDeviceMemoryPrefs,
} from './memoryPrefs.ts'

describe('on-device memory prefs', () => {
  it('defaults to lazy load and auto release', () => {
    const prefs = normalizeOnDeviceMemoryPrefs({})
    assert.equal(prefs.lazyLoadLlm, true)
    assert.equal(prefs.autoUnloadOnBackground, true)
    assert.equal(prefs.autoUnloadOnLowMemory, true)
  })

  it('round-trips through localStorage', () => {
    const prev = globalThis.localStorage
    const mem = new Map<string, string>()
    ;(globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => {
        mem.set(k, v)
      },
      removeItem: (k) => {
        mem.delete(k)
      },
      clear: () => mem.clear(),
      key: () => null,
      length: 0,
    } as Storage
    try {
      saveOnDeviceMemoryPrefs({
        lazyLoadLlm: false,
        autoUnloadOnBackground: false,
      })
      const loaded = loadOnDeviceMemoryPrefs()
      assert.equal(loaded.lazyLoadLlm, false)
      assert.equal(loaded.autoUnloadOnBackground, false)
      assert.equal(loaded.autoUnloadOnLowMemory, true)
    } finally {
      ;(globalThis as { localStorage?: Storage }).localStorage = prev
    }
  })
})

describe('on-device memory bridge', () => {
  it('canUseOnDeviceMemoryBridge is false without window', () => {
    assert.equal(canUseOnDeviceMemoryBridge(), false)
  })

  it('detects loaded models from status snapshot', () => {
    assert.equal(
      hasLoadedOnDeviceModels({
        policy: normalizeOnDeviceMemoryPrefs({}),
        loadedLlmModelId: '',
        loadedAsrPackId: '',
        loadedTtsPackId: '',
        loadedImagePackId: '',
        speechEngineInstalled: true,
        totalRamMb: 8000,
        availMb: 2000,
        processPssMb: 400,
      }),
      false,
    )
    assert.equal(
      hasLoadedOnDeviceModels({
        policy: normalizeOnDeviceMemoryPrefs({}),
        loadedLlmModelId: 'qwen35-08b',
        loadedAsrPackId: '',
        loadedTtsPackId: '',
        loadedImagePackId: '',
        speechEngineInstalled: false,
        totalRamMb: 8000,
        availMb: 2000,
        processPssMb: 400,
      }),
      true,
    )
    assert.equal(
      hasLoadedOnDeviceModels({
        policy: normalizeOnDeviceMemoryPrefs({}),
        loadedLlmModelId: '',
        loadedAsrPackId: '',
        loadedTtsPackId: '',
        loadedImagePackId: 'image-ondevice-fast',
        speechEngineInstalled: false,
        totalRamMb: 8000,
        availMb: 2000,
        processPssMb: 400,
      }),
      true,
    )
  })
})
