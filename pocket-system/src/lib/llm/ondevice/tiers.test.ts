import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
} from './ids.ts'
import {
  applyOnDeviceCapabilityTier,
  loadOnDeviceLlmPrefs,
  normalizeOnDeviceLlmPrefs,
} from './prefs.ts'
import {
  capabilityTierForEffort,
  capabilityTierForModelId,
  defaultModelIdForCapabilityTier,
  defaultSlmBindings,
  effortTiersForCapabilityTier,
  installedModelIdForCapabilityTier,
  seedEmptySlmBindings,
} from './tiers.ts'

const memory = new Map<string, string>()

before(() => {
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
})

afterEach(() => memory.clear())

describe('on-device capability tiers', () => {
  it('maps Fast / Standard / High onto catalog packs and effort slots', () => {
    assert.equal(defaultModelIdForCapabilityTier('fast'), ONDEVICE_MODEL_SMOLLM_135M_ID)
    assert.equal(defaultModelIdForCapabilityTier('standard'), ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(defaultModelIdForCapabilityTier('high'), ONDEVICE_MODEL_QWEN35_2B_ID)
    assert.equal(capabilityTierForModelId(ONDEVICE_MODEL_SMOLLM_135M_ID), 'fast')
    assert.equal(capabilityTierForEffort('turbo'), 'fast')
    assert.equal(capabilityTierForEffort('standard'), 'standard')
    assert.equal(capabilityTierForEffort('siege'), 'high')
    assert.deepEqual(effortTiersForCapabilityTier('high'), ['siege', 'uncapped'])
  })

  it('seeds default config-set SLM bindings without overwriting filled slots', () => {
    const seeded = defaultSlmBindings()
    assert.equal(seeded.turbo?.modelId, ONDEVICE_MODEL_SMOLLM_135M_ID)
    assert.equal(seeded.standard?.modelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(seeded.siege?.modelId, ONDEVICE_MODEL_QWEN35_2B_ID)
    const kept = seedEmptySlmBindings({
      standard: { providerId: 'ondevice_local', modelId: ONDEVICE_MODEL_QWEN35_2B_ID },
    })
    assert.equal(kept.standard?.modelId, ONDEVICE_MODEL_QWEN35_2B_ID)
    assert.equal(kept.turbo?.modelId, ONDEVICE_MODEL_SMOLLM_135M_ID)
  })

  it('pins local use when applying a capability tier', () => {
    memory.set(
      'sepzok.llm.ondevice.v1',
      JSON.stringify({
        installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
        activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        lightAppUsesOnDevice: false,
      }),
    )
    const next = applyOnDeviceCapabilityTier('standard')
    assert.equal(next.lightAppUsesOnDevice, true)
    assert.equal(next.activeModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
  })

  it('applies a preferred tier to active id only when that pack is installed', () => {
    memory.set(
      'sepzok.llm.ondevice.v1',
      JSON.stringify({
        installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
        activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        lightAppUsesOnDevice: true,
      }),
    )
    const high = applyOnDeviceCapabilityTier('high')
    assert.equal(high.preferredCapabilityTier, 'high')
    assert.equal(high.activeModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    const standard = applyOnDeviceCapabilityTier('standard')
    assert.equal(standard.activeModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(
      installedModelIdForCapabilityTier('high', standard.installedModelIds),
      '',
    )
    assert.equal(
      installedModelIdForCapabilityTier('high', [ONDEVICE_MODEL_QWEN35_4B_ID]),
      ONDEVICE_MODEL_QWEN35_4B_ID,
    )
  })

  it('derives preferred tier from a stored active model when missing', () => {
    const prefs = normalizeOnDeviceLlmPrefs({
      installedModelIds: [ONDEVICE_MODEL_QWEN35_2B_ID],
      activeModelId: ONDEVICE_MODEL_QWEN35_2B_ID,
      lightAppUsesOnDevice: true,
    })
    assert.equal(prefs.preferredCapabilityTier, 'high')
    assert.equal(loadOnDeviceLlmPrefs().preferredCapabilityTier, 'standard')
  })
})
