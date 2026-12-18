import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  createOnDeviceProvider,
  createOfficialProvider,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { configSetsFromEffortBindings, ensureConfigSets } from './configSets.ts'
import {
  bindSlmOnDevice,
  bindTextOnDevice,
  hostSlmUsesOnDevice,
  peelOnDeviceFromLlmSlot,
} from './languageSlots.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
  ONDEVICE_MODEL_QWEN35_9B_ID,
} from './ondevice/ids.ts'
import { ONDEVICE_MODEL_ROWS } from './ondevice/catalog.generated.ts'

const toolOnlyModelId = ONDEVICE_MODEL_ROWS.find((row) => row.kind === 'tool')!.id

function settingsWithOnDeviceOnText(): ApiSettings {
  const official = createOfficialProvider(['fixture-official'])
  const ondevice = createOnDeviceProvider()
  const effortBindings = {
    turbo: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_08B_ID },
    standard: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_08B_ID },
    siege: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_08B_ID },
    uncapped: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_08B_ID },
  }
  return {
    providers: [official, ondevice],
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    baseUrl: '',
    apiKey: '',
    model: ONDEVICE_MODEL_QWEN35_08B_ID,
    aiTransport: 'ondevice',
    models: [ONDEVICE_MODEL_QWEN35_08B_ID],
    effortModels: {
      turbo: ONDEVICE_MODEL_QWEN35_08B_ID,
      standard: ONDEVICE_MODEL_QWEN35_08B_ID,
      siege: ONDEVICE_MODEL_QWEN35_08B_ID,
      uncapped: ONDEVICE_MODEL_QWEN35_08B_ID,
    },
  }
}

describe('languageSlots', () => {
  it('peels on-device text bindings into slm and restores official LLM', () => {
    const peeled = peelOnDeviceFromLlmSlot(settingsWithOnDeviceOnText())
    assert.equal(
      peeled.effortBindings.standard.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    const sets = ensureConfigSets(peeled)
    assert.equal(
      sets.local?.bindings?.slm?.standard?.providerId,
      ONDEVICE_PROVIDER_ID,
    )
    assert.equal(
      sets.local?.bindings?.slm?.standard?.modelId,
      ONDEVICE_MODEL_QWEN35_08B_ID,
    )
    assert.notEqual(
      sets.local?.bindings?.text?.standard?.providerId,
      ONDEVICE_PROVIDER_ID,
    )
  })

  it('bindSlmOnDevice does not overwrite text / effortBindings', () => {
    const byok = createByokProvider({ apiKey: 'sk-test' })
    const effortBindings = {
      turbo: { providerId: byok.id, modelId: 'deepseek-v4-flash' },
      standard: { providerId: byok.id, modelId: 'deepseek-v4-flash' },
      siege: { providerId: byok.id, modelId: 'deepseek-v4-flash' },
      uncapped: { providerId: byok.id, modelId: 'deepseek-v4-flash' },
    }
    const base: ApiSettings = {
      providers: [byok],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      baseUrl: byok.baseUrl || '',
      apiKey: 'sk-test',
      model: 'deepseek-v4-flash',
      aiTransport: 'byok',
      models: ['deepseek-v4-flash'],
      effortModels: {
        turbo: 'deepseek-v4-flash',
        standard: 'deepseek-v4-flash',
        siege: 'deepseek-v4-flash',
        uncapped: 'deepseek-v4-flash',
      },
    }
    const next = bindSlmOnDevice(base, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(next.effortBindings.standard.providerId, byok.id)
    assert.equal(next.effortBindings.standard.modelId, 'deepseek-flash')
    const slm = ensureConfigSets(next).local?.bindings?.slm?.standard
    assert.equal(slm?.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(slm?.modelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    const afterHigh = bindSlmOnDevice(next, ONDEVICE_MODEL_QWEN35_2B_ID)
    const slmAfter = ensureConfigSets(afterHigh).local?.bindings?.slm
    assert.equal(slmAfter?.standard?.modelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(slmAfter?.siege?.modelId, ONDEVICE_MODEL_QWEN35_2B_ID)
    assert.equal(slmAfter?.uncapped?.modelId, ONDEVICE_MODEL_QWEN35_2B_ID)
    const afterNeedle = bindSlmOnDevice(afterHigh, toolOnlyModelId)
    const slmNeedle = ensureConfigSets(afterNeedle).local?.bindings?.slm
    assert.equal(slmNeedle?.standard?.modelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(slmNeedle?.siege?.modelId, ONDEVICE_MODEL_QWEN35_2B_ID)
  })

  it('keeps Studio-eligible 4B on the text slot and bindTextOnDevice writes it', () => {
    const official = createOfficialProvider(['fixture-official'])
    const ondevice = createOnDeviceProvider()
    const effortBindings = {
      turbo: { providerId: official.id, modelId: official.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const base: ApiSettings = {
      providers: [official, ondevice],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      baseUrl: '',
      apiKey: '',
      model: official.models[0]!.id,
      aiTransport: 'pocket_proxy',
      models: [official.models[0]!.id],
      effortModels: {
        turbo: official.models[0]!.id,
        standard: official.models[0]!.id,
        siege: official.models[0]!.id,
        uncapped: official.models[0]!.id,
      },
    }
    const bound = bindTextOnDevice(base, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(bound.effortBindings.standard.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(bound.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(bound.aiTransport, 'ondevice')
    const boundNine = bindTextOnDevice(base, ONDEVICE_MODEL_QWEN35_9B_ID)
    assert.equal(boundNine.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_9B_ID)
    const peeled = peelOnDeviceFromLlmSlot(bound)
    assert.equal(peeled.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_4B_ID)
    const rejected = bindTextOnDevice(base, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(rejected.effortBindings.standard.providerId, official.id)
  })

  it('hostSlmUsesOnDevice follows the light-app flag, not Studio text', () => {
    assert.equal(
      hostSlmUsesOnDevice({
        installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
        activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        lightAppUsesOnDevice: true,
      }),
      true,
    )
    assert.equal(
      hostSlmUsesOnDevice({
        installedModelIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
        activeModelId: ONDEVICE_MODEL_QWEN35_08B_ID,
        lightAppUsesOnDevice: false,
      }),
      false,
    )
  })
})
