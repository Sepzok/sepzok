import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
} from './ids.ts'
import {
  resolveOnDeviceAutoStartModelId,
  shouldAutoStartOnDeviceLlm,
} from './autostart.ts'
import type { OnDeviceLlmRuntimeStatus } from './infer.ts'
import type { OnDeviceLlmPrefs } from './prefs.ts'

function runtime(
  partial: Partial<OnDeviceLlmRuntimeStatus> = {},
): OnDeviceLlmRuntimeStatus {
  return {
    installedModelIds: [],
    loadedModelId: '',
    llmStuck: false,
    llmBusy: false,
    ...partial,
  }
}

function prefs(partial: Partial<OnDeviceLlmPrefs> = {}): OnDeviceLlmPrefs {
  return {
    installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
    activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
    lightAppUsesOnDevice: true,
    preferredCapabilityTier: 'standard',
    ...partial,
  }
}

describe('shouldAutoStartOnDeviceLlm', () => {
  it('skips without a model id', () => {
    assert.equal(
      shouldAutoStartOnDeviceLlm({
        modelId: undefined,
        canUse: true,
        runtime: runtime(),
      }),
      false,
    )
  })

  it('skips when native engine is unavailable', () => {
    assert.equal(
      shouldAutoStartOnDeviceLlm({
        modelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        canUse: false,
        runtime: runtime(),
      }),
      false,
    )
  })

  it('skips when runtime status is unknown', () => {
    assert.equal(
      shouldAutoStartOnDeviceLlm({
        modelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        canUse: true,
        runtime: null,
      }),
      false,
    )
  })

  it('skips when the engine is stuck', () => {
    assert.equal(
      shouldAutoStartOnDeviceLlm({
        modelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        canUse: true,
        runtime: runtime({ llmStuck: true }),
      }),
      false,
    )
  })

  it('loads when the requested model is not in RAM', () => {
    assert.equal(
      shouldAutoStartOnDeviceLlm({
        modelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        canUse: true,
        runtime: runtime({ loadedModelId: '' }),
      }),
      true,
    )
  })

  it('skips when the requested model is already loaded', () => {
    assert.equal(
      shouldAutoStartOnDeviceLlm({
        modelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        canUse: true,
        runtime: runtime({ loadedModelId: ONDEVICE_MODEL_QWEN35_08B_ID }),
      }),
      false,
    )
  })
})

describe('resolveOnDeviceAutoStartModelId', () => {
  it('keeps an explicit request', () => {
    assert.equal(
      resolveOnDeviceAutoStartModelId({
        requestedModelId: ONDEVICE_MODEL_QWEN35_2B_ID,
        prefs: prefs(),
        runtime: runtime({ loadedModelId: ONDEVICE_MODEL_QWEN35_08B_ID }),
      }),
      ONDEVICE_MODEL_QWEN35_2B_ID,
    )
  })

  it('uses the active installed id when nothing is loaded', () => {
    assert.equal(
      resolveOnDeviceAutoStartModelId({
        requestedModelId: '',
        prefs: prefs(),
        runtime: runtime(),
      }),
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })

  it('maps a requested tier to the installed pack', () => {
    assert.equal(
      resolveOnDeviceAutoStartModelId({
        requestedTier: 'standard',
        prefs: prefs(),
        runtime: runtime({
          installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
        }),
      }),
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })

  it('does not fall across tiers when the requested pack is missing', () => {
    assert.equal(
      resolveOnDeviceAutoStartModelId({
        requestedTier: 'high',
        prefs: prefs(),
        runtime: runtime(),
      }),
      '',
    )
  })

  it('uses another installed pack on the same tier', () => {
    assert.equal(
      resolveOnDeviceAutoStartModelId({
        requestedTier: 'high',
        prefs: prefs({
          installedModelIds: [ONDEVICE_MODEL_QWEN35_4B_ID],
          activeModelId: ONDEVICE_MODEL_QWEN35_4B_ID,
        }),
        runtime: runtime({ installedModelIds: [ONDEVICE_MODEL_QWEN35_4B_ID] }),
      }),
      ONDEVICE_MODEL_QWEN35_4B_ID,
    )
  })

  it('prefers the loaded model over a stale active id', () => {
    assert.equal(
      resolveOnDeviceAutoStartModelId({
        requestedModelId: '  ',
        prefs: prefs({
          activeModelId: ONDEVICE_MODEL_QWEN35_2B_ID,
          installedModelIds: [
            ONDEVICE_MODEL_QWEN35_2B_ID,
            ONDEVICE_MODEL_QWEN35_08B_ID,
          ],
        }),
        runtime: runtime({ loadedModelId: ONDEVICE_MODEL_QWEN35_08B_ID }),
      }),
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
  })
})
