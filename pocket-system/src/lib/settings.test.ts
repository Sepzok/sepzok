import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from './capability/query.ts'
import { isByokUiEnabled, setByokUiEnabled } from './cloud/byokUi.ts'
import { setPreferOfficialCloudEnabled } from './cloud/preferOfficialCloud.ts'
import { DEFAULT_MODEL_RATES_CNY } from './llm/cost.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  ONDEVICE_PROVIDER_ID,
  projectLegacyFields,
} from './llm/aiProviders.ts'
import { configSetsFromEffortBindings } from './llm/configSets.ts'
import { bindTextOnDevice } from './llm/languageSlots.ts'
import { ONDEVICE_MODEL_QWEN35_4B_ID } from './llm/ondevice/ids.ts'
import {
  BYOK_TO_OFFICIAL_MIGRATION_KEY,
  hasApiKey,
  loadSettings,
  migrateByokToOfficialOnce,
  normalizeLlmModel,
  saveSettings,
} from './settings.ts'
import type { ApiSettings } from '../types'

const STORAGE_KEY = 'pocket.settings.v1'
const SEEDED_KEY = 'pocket.settings.seededFromEnv'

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

describe('normalizeLlmModel', () => {
  it('maps retired DeepSeek ids to Flash', () => {
    assert.equal(normalizeLlmModel('deepseek-chat'), 'deepseek-flash')
    assert.equal(normalizeLlmModel('deepseek-reasoner'), 'deepseek-flash')
    assert.equal(normalizeLlmModel('deepseek-v4-flash'), 'deepseek-flash')
    assert.equal(
      normalizeLlmModel('deepseek-v4-flash-vision-exp'),
      'deepseek-flash',
    )
  })

  it('passes through current model ids', () => {
    assert.equal(normalizeLlmModel('deepseek-flash'), 'deepseek-flash')
    assert.equal(normalizeLlmModel('deepseek-v4-pro'), 'deepseek-v4-pro')
    assert.equal(normalizeLlmModel('gpt-4o-mini'), 'gpt-4o-mini')
  })

  it('defaults empty to deepseek-flash', () => {
    assert.equal(normalizeLlmModel(''), 'deepseek-flash')
    assert.equal(normalizeLlmModel('   '), 'deepseek-flash')
  })
})

describe('modelRatesCny settings', () => {
  it('loadSettings merges default flash/pro rates when absent', () => {
    installLocalStorageMock()
    memory.set(SEEDED_KEY, '1')
    memory.set(
      STORAGE_KEY,
      JSON.stringify({
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'sk-x',
        model: 'deepseek-v4-flash',
        aiTransport: 'byok',
      }),
    )
    const settings = loadSettings()
    assert.deepEqual(
      settings.modelRatesCny?.['deepseek-flash'],
      DEFAULT_MODEL_RATES_CNY['deepseek-flash'],
    )
    assert.deepEqual(
      settings.modelRatesCny?.['deepseek-v4-pro'],
      DEFAULT_MODEL_RATES_CNY['deepseek-v4-pro'],
    )
    assert.equal(settings.trackCostCny, true)
    assert.deepEqual(settings.models, [
      'deepseek-flash',
      'deepseek-v4-pro',
    ])
    assert.equal(settings.effortModels?.turbo, 'deepseek-flash')
    assert.equal(settings.effortModels?.siege, 'deepseek-flash')
  })

  it('saveSettings persists rate overrides and reloads them', () => {
    installLocalStorageMock()
    memory.set(SEEDED_KEY, '1')
    saveSettings({
      providers: [],
      effortBindings: {
        turbo: { providerId: 'legacy', modelId: 'deepseek-v4-pro' },
        standard: { providerId: 'legacy', modelId: 'deepseek-v4-pro' },
        siege: { providerId: 'legacy', modelId: 'deepseek-v4-pro' },
        uncapped: { providerId: 'legacy', modelId: 'deepseek-v4-pro' },
      },
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-x',
      model: 'deepseek-v4-pro',
      aiTransport: 'byok',
      modelRatesCny: {
        ...DEFAULT_MODEL_RATES_CNY,
        'deepseek-v4-pro': {
          inputCacheHitPer1M: 0.1,
          inputCacheMissPer1M: 9,
          outputPer1M: 12,
        },
      },
    })
    const settings = loadSettings()
    assert.equal(settings.modelRatesCny?.['deepseek-v4-pro'].inputCacheMissPer1M, 9)
    assert.equal(settings.modelRatesCny?.['deepseek-flash'].outputPer1M, 4)
  })

  it('persists trackCostCny false and effortModels', () => {
    installLocalStorageMock()
    memory.set(SEEDED_KEY, '1')
    saveSettings({
      providers: [],
      effortBindings: {
        turbo: { providerId: 'legacy', modelId: 'deepseek-v4-flash' },
        standard: { providerId: 'legacy', modelId: 'deepseek-v4-flash' },
        siege: { providerId: 'legacy', modelId: 'deepseek-v4-pro' },
        uncapped: { providerId: 'legacy', modelId: 'deepseek-v4-flash' },
      },
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-x',
      model: 'deepseek-v4-flash',
      aiTransport: 'byok',
      trackCostCny: false,
      models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
      effortModels: {
        turbo: 'deepseek-v4-flash',
        standard: 'deepseek-v4-flash',
        siege: 'deepseek-v4-pro',
        uncapped: 'deepseek-v4-flash',
      },
      modelRatesCny: { ...DEFAULT_MODEL_RATES_CNY },
    })
    const settings = loadSettings()
    assert.equal(settings.trackCostCny, false)
    assert.equal(settings.effortModels?.siege, 'deepseek-v4-pro')
    assert.equal(settings.effortModels?.turbo, 'deepseek-flash')
  })

  it('normalizes invalid effort model ids to flash', () => {
    installLocalStorageMock()
    memory.set(SEEDED_KEY, '1')
    memory.set(
      STORAGE_KEY,
      JSON.stringify({
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'sk-x',
        model: 'deepseek-v4-flash',
        models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
        effortModels: { siege: 'not-in-catalog' },
      }),
    )
    const settings = loadSettings()
    assert.equal(settings.effortModels?.siege, 'deepseek-flash')
  })
})

describe('on-device Studio 4B', () => {
  it('saveSettings keeps 4B on the text slot and marks ondevice ready', () => {
    installLocalStorageMock()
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
      ...projectLegacyFields({ providers: [official, ondevice], effortBindings }),
    }
    saveSettings(bindTextOnDevice(base, ONDEVICE_MODEL_QWEN35_4B_ID))
    const loaded = loadSettings()
    assert.equal(loaded.aiTransport, 'ondevice')
    assert.equal(loaded.effortBindings.standard.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(loaded.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(hasApiKey(loaded), false)
    memory.set(
      'sepzok.llm.ondevice.v1',
      JSON.stringify({
        installedModelIds: [ONDEVICE_MODEL_QWEN35_4B_ID],
        activeModelId: ONDEVICE_MODEL_QWEN35_4B_ID,
      }),
    )
    assert.equal(hasApiKey(loaded), true)
  })

  it('does not treat Studio 4B as BYOK during official migration', () => {
    installLocalStorageMock()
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
      ...projectLegacyFields({ providers: [official, ondevice], effortBindings }),
    }
    const bound = bindTextOnDevice(base, ONDEVICE_MODEL_QWEN35_4B_ID)
    const next = migrateByokToOfficialOnce(bound)
    assert.equal(next.effortBindings.standard.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(next.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(next.aiTransport, 'ondevice')
  })
})

describe('migrateByokToOfficialOnce', () => {
  function keyedByokSettings(): ApiSettings {
    const providers = [
      createOfficialProvider(['fixture-official']),
      createByokProvider({ apiKey: 'sk-byok' }),
    ]
    const effortBindings = {
      turbo: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-flash' },
      standard: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-flash' },
      siege: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-pro' },
      uncapped: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-flash' },
    }
    return {
      providers,
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers, effortBindings }),
    }
  }

  it('no longer rewrites BYOK bindings; marks legacy migration key only', () => {
    installLocalStorageMock()
    memory.set(
      'sepzok.cloud.service.v1',
      JSON.stringify({ profile: 'official' }),
    )
    memory.set('pocket.ai.byokUi', '1')
    const start = keyedByokSettings()
    const next = migrateByokToOfficialOnce(start)
    assert.equal(next.effortBindings.standard.providerId, 'byok_deepseek')
    assert.equal(next.effortBindings.siege.providerId, 'byok_deepseek')
    assert.equal(localStorage.getItem(BYOK_TO_OFFICIAL_MIGRATION_KEY), '1')
  })

  it('marks migration key without changing own-first bindings', () => {
    installLocalStorageMock()
    const start = keyedByokSettings()
    const next = migrateByokToOfficialOnce(start)
    assert.equal(next.effortBindings.standard.providerId, 'byok_deepseek')
    assert.equal(localStorage.getItem(BYOK_TO_OFFICIAL_MIGRATION_KEY), '1')
  })

  it('turning prefer off unlocks BYOK and moves leftover official bindings onto a saved key', () => {
    installLocalStorageMock()
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    setByokUiEnabled(false)
    const official = createOfficialProvider(['fixture-official'])
    const byok = createByokProvider({ apiKey: 'sk-byok' })
    const effortBindings = {
      turbo: { providerId: official.id, modelId: official.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    saveSettings({
      providers: [official, byok],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers: [official, byok], effortBindings }),
    })
    setPreferOfficialCloudEnabled(false)
    assert.equal(isByokUiEnabled(), true)
    assert.equal(loadSettings().effortBindings.standard.providerId, byok.id)
  })

  it('does not unlock BYOK when the channel leaves ai.byok off', () => {
    installLocalStorageMock()
    installChannelSlot(null)
    setPreferOfficialCloudEnabled(false)
    assert.equal(isByokUiEnabled(), false)
  })

  it('does not run again after the migration flag is set', () => {
    installLocalStorageMock()
    memory.set(BYOK_TO_OFFICIAL_MIGRATION_KEY, '1')
    const start = keyedByokSettings()
    const next = migrateByokToOfficialOnce(start)
    assert.equal(next.effortBindings.standard.providerId, 'byok_deepseek')
    assert.equal(next.aiTransport, 'byok')
  })
})

describe('capability module transport', () => {
  it('persists off and ondevice even when the text slot is official', () => {
    installLocalStorageMock()
    memory.set(SEEDED_KEY, '1')
    memory.set(BYOK_TO_OFFICIAL_MIGRATION_KEY, '1')
    const cur = loadSettings()
    saveSettings({
      ...cur,
      aiTransport: 'ondevice',
      aiTransportBeforeOnDevice: 'pocket_proxy',
    })
    const ondevice = loadSettings()
    assert.equal(ondevice.aiTransport, 'ondevice')
    assert.equal(ondevice.aiTransportBeforeOnDevice, 'pocket_proxy')
    saveSettings({ ...ondevice, aiTransport: 'off' })
    assert.equal(loadSettings().aiTransport, 'off')
  })
})

describe('legacy provider kind migration', () => {
  it('loadSettings maps persisted openai_compat/anthropic to wire ids and saves no legacy kind', () => {
    installLocalStorageMock()
    memory.set('sepzok.settings.seededFromEnv', '1')
    memory.set(
      'sepzok.settings.v1',
      JSON.stringify({
        aiTransport: 'byok',
        providers: [
          {
            id: 'byok_openai',
            kind: 'openai_compat',
            name: 'OpenAI 兼容',
            baseUrl: 'https://api.example.com/v1',
            apiKey: 'sk-openai',
            models: [{ id: 'gpt-4o-mini' }],
          },
          {
            id: 'byok_anthropic',
            kind: 'anthropic',
            name: 'Anthropic',
            baseUrl: 'https://api.anthropic.com',
            apiKey: 'sk-ant',
            models: [{ id: 'claude-sonnet-4-5' }],
          },
        ],
        effortBindings: {
          turbo: { providerId: 'byok_openai', modelId: 'gpt-4o-mini' },
          standard: { providerId: 'byok_anthropic', modelId: 'claude-sonnet-4-5' },
          siege: { providerId: 'byok_anthropic', modelId: 'claude-sonnet-4-5' },
          uncapped: { providerId: 'byok_anthropic', modelId: 'claude-sonnet-4-5' },
        },
      }),
    )
    const loaded = loadSettings()
    const kinds = Object.fromEntries(loaded.providers.map((p) => [p.id, p.kind]))
    assert.equal(kinds.byok_openai, 'chat_completions')
    assert.equal(kinds.byok_anthropic, 'messages')
    const anthropicAfterLoad = loaded.providers.find((p) => p.id === 'byok_anthropic')!
    assert.equal(anthropicAfterLoad.models[0]?.id, 'claude-sonnet-5-5')
    assert.equal(loaded.effortBindings.standard.modelId, 'claude-sonnet-5-5')

    saveSettings(loaded)
    const persisted = memory.get('sepzok.settings.v1') ?? ''
    assert.equal(persisted.includes('"openai_compat"'), false)
    assert.equal(persisted.includes('"anthropic"'), false)

    const reloaded = loadSettings()
    const kindsAgain = Object.fromEntries(reloaded.providers.map((p) => [p.id, p.kind]))
    assert.equal(kindsAgain.byok_openai, 'chat_completions')
    assert.equal(kindsAgain.byok_anthropic, 'messages')

    const anthropic = reloaded.providers.find((p) => p.id === 'byok_anthropic')!
    assert.equal(anthropic.models[0]?.id, 'claude-sonnet-5-5')
    assert.equal(reloaded.effortBindings.standard.modelId, 'claude-sonnet-5-5')
    assert.equal(persisted.includes('claude-sonnet-4-5'), false)
    assert.equal(persisted.includes('claude-opus-4-5'), false)
    assert.equal(persisted.includes('claude-haiku-4-5'), false)
  })
})
