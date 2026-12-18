import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { OnDeviceImageError } from './inferErrors.ts'
import {
  defaultOnDeviceImageGenDraft,
  loadOnDeviceImageGenDraft,
  normalizeOnDeviceImageCfg,
  normalizeOnDeviceImageSeed,
  normalizeOnDeviceImageSize,
  normalizeOnDeviceImageSteps,
  ONDEVICE_IMAGE_GEN_CFG_DEFAULT,
  ONDEVICE_IMAGE_GEN_SEED_RANDOM,
  ONDEVICE_IMAGE_GEN_STEPS_DEFAULT,
  saveOnDeviceImageGenDraft,
} from './genParams.ts'

const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

describe('on-device image gen params', { concurrency: false }, () => {
  beforeEach(() => {
    installStorage()
  })
  afterEach(() => {
    mem.clear()
  })

  it('defaults to Turbo-safe steps=4 and cfg=1', () => {
    const draft = defaultOnDeviceImageGenDraft()
    assert.equal(draft.steps, ONDEVICE_IMAGE_GEN_STEPS_DEFAULT)
    assert.equal(draft.cfg, ONDEVICE_IMAGE_GEN_CFG_DEFAULT)
    assert.equal(draft.seed, ONDEVICE_IMAGE_GEN_SEED_RANDOM)
    assert.equal(draft.size, 512)
    assert.equal(normalizeOnDeviceImageSteps(undefined), 4)
    assert.equal(normalizeOnDeviceImageCfg(undefined), 1)
    assert.equal(normalizeOnDeviceImageSeed(undefined), -1)
    assert.equal(normalizeOnDeviceImageSize(512), 512)
    assert.equal(normalizeOnDeviceImageSize(768), 768)
  })

  it('rejects out-of-range steps, cfg, seed, and size', () => {
    assert.throws(() => normalizeOnDeviceImageSteps(0), OnDeviceImageError)
    assert.equal(normalizeOnDeviceImageSteps(20), 20)
    assert.throws(() => normalizeOnDeviceImageSteps(21), OnDeviceImageError)
    assert.throws(() => normalizeOnDeviceImageCfg(-0.5), OnDeviceImageError)
    assert.throws(() => normalizeOnDeviceImageCfg(8.5), OnDeviceImageError)
    assert.throws(() => normalizeOnDeviceImageSeed(-2), OnDeviceImageError)
    assert.throws(() => normalizeOnDeviceImageSize(256), OnDeviceImageError)
  })

  it('round-trips a saved draft', () => {
    const saved = saveOnDeviceImageGenDraft({
      prompt: 'red apple',
      negativePrompt: 'blur',
      steps: 3,
      cfg: 1.5,
      seed: 42,
      size: 768,
    })
    assert.deepEqual(loadOnDeviceImageGenDraft(), saved)
  })
})
