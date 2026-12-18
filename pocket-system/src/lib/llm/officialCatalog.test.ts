import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  adoptOfficialAiIfNeeded,
  adoptOwnAiIfOfficialUnavailable,
  applyOfficialCatalogToSettings,
  parseOfficialLlmCatalog,
} from './officialCatalog.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  OFFICIAL_PROVIDER_DISPLAY_NAME,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import { bindTextOnDevice } from './languageSlots.ts'
import { applyLocalSlotBinding } from './slotPrefs.ts'
import { ONDEVICE_MODEL_QWEN35_4B_ID } from './ondevice/ids.ts'
import type { ApiSettings } from '../../types'
import { configSetsFromEffortBindings } from './configSets.ts'

function baseSettings(): ApiSettings {
  const providers = [createOfficialProvider(['fixture-official']), createByokProvider({ apiKey: 'sk-byok' })]
  const effortBindings = {
    turbo: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: 'qwen3.5-flash' },
    standard: {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'qwen3.5-flash',
    },
    siege: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-pro' },
    uncapped: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-pro' },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

describe('officialCatalog', () => {
  it('projects text tiers onto official without storing secrets', () => {
    const catalog = parseOfficialLlmCatalog({
      configSetId: 'default',
      configSetName: '默认配置',
      inheritDefault: true,
      capabilities: {
        text: {
          turbo: {
            modelId: 'fast-x',
            label: 'Fast',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
          standard: {
            modelId: 'std-x',
            label: 'Std',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
          siege: {
            modelId: 'std-x',
            label: 'Std',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
          uncapped: {
            modelId: 'std-x',
            label: 'Std',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
        },
      },
    })
    assert.ok(catalog)
    const next = applyOfficialCatalogToSettings(baseSettings(), catalog)
    const official = next.providers.find(
      (p) => p.id === POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(official?.name, OFFICIAL_PROVIDER_DISPLAY_NAME)
    assert.ok(official?.models.map((m) => m.id).includes('fast-x'))
    assert.ok(official?.models.map((m) => m.id).includes('std-x'))
    assert.deepEqual(next.effortBindings.turbo, {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: 'fast-x',
    })
    assert.equal(next.effortBindings.siege.providerId, 'byok_deepseek')
    assert.equal(official?.apiKey, undefined)
    assert.equal(official?.baseUrl, undefined)
    const byok = next.providers.find((p) => p.id === 'byok_deepseek')
    assert.equal(byok?.apiKey, 'sk-byok')
    // Legacy projection follows standard-tier official → no upstream secrets on root
    assert.equal(next.apiKey, '')
    assert.equal(next.baseUrl, '')
    assert.equal(next.aiTransport, 'pocket_proxy')
    assert.equal(
      next.configSets?.local?.bindings?.text?.turbo?.modelId,
      'fast-x',
    )
    assert.equal(
      next.configSets?.local?.bindings?.text?.siege?.providerId,
      'byok_deepseek',
    )
  })

  it('parses selectable sets, model pool, and customize flags', () => {
    const catalog = parseOfficialLlmCatalog({
      configSetId: 'default',
      configSetName: '默认',
      inheritDefault: true,
      opsPinned: false,
      customizeEnabled: true,
      canCustomize: true,
      canSelectConfigSet: true,
      preferredConfigSetId: 'default',
      selectableConfigSets: [
        { id: 'default', name: '默认', isDefault: true },
        { id: 'vip', name: 'VIP', isDefault: false },
      ],
      modelPool: [
        {
          providerId: 'tokenhub',
          providerName: 'TokenHub',
          modelId: 'fast-x',
          label: 'Fast',
          categories: ['language'],
        },
      ],
      capabilities: {
        text: {
          standard: {
            modelId: 'fast-x',
            label: 'Fast',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
        },
      },
    })
    assert.ok(catalog)
    assert.equal(catalog.customizeEnabled, true)
    assert.equal(catalog.selectableConfigSets?.length, 2)
    assert.equal(catalog.modelPool?.[0]?.modelId, 'fast-x')
    const next = applyOfficialCatalogToSettings(baseSettings(), catalog)
    assert.ok(
      next.providers
        .find((p) => p.id === POCKET_OFFICIAL_PROVIDER_ID)
        ?.models.some((m) => m.id === 'fast-x'),
    )
  })

  it('backfills empty visual from text official models when catalog omits visual', () => {
    const catalog = parseOfficialLlmCatalog({
      configSetId: 'default',
      configSetName: '默认配置',
      inheritDefault: true,
      capabilities: {
        text: {
          turbo: {
            modelId: 'vision-x',
            label: 'Vision',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
          standard: {
            modelId: 'vision-x',
            label: 'Vision',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
          siege: {
            modelId: 'vision-x',
            label: 'Vision',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
          uncapped: {
            modelId: 'vision-x',
            label: 'Vision',
            providerId: 'tokenhub',
            providerName: 'TokenHub',
          },
        },
      },
    })
    assert.ok(catalog)
    const next = applyOfficialCatalogToSettings(baseSettings(), catalog)
    assert.equal(
      next.configSets?.local?.bindings?.visual_understanding?.standard
        ?.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(
      next.configSets?.local?.bindings?.visual_understanding?.standard?.modelId,
      'vision-x',
    )
    assert.equal(
      next.configSets?.local?.bindings?.text?.siege?.providerId,
      'byok_deepseek',
    )
  })

  it('replaces shipped Qwen draft models and Sepzok-era official name', () => {
    const catalog = parseOfficialLlmCatalog({
      configSetId: 'default',
      configSetName: '火山引擎',
      inheritDefault: true,
      capabilities: {
        text: {
          turbo: {
            modelId: 'deepseek-v4-flash-ga-260731',
            label: 'DeepSeek Flash',
            providerId: 'volcengine_ark',
            providerName: '火山引擎方舟',
          },
          standard: {
            modelId: 'deepseek-v4-flash-ga-260731',
            label: 'DeepSeek Flash',
            providerId: 'volcengine_ark',
            providerName: '火山引擎方舟',
          },
          siege: {
            modelId: 'glm-5-2-260617',
            label: 'GLM',
            providerId: 'volcengine_ark',
            providerName: '火山引擎方舟',
          },
          uncapped: {
            modelId: 'glm-5-2-260617',
            label: 'GLM',
            providerId: 'volcengine_ark',
            providerName: '火山引擎方舟',
          },
        },
      },
      modelPool: [
        {
          providerId: 'volcengine_ark',
          providerName: '火山引擎方舟',
          modelId: 'deepseek-v4-flash-ga-260731',
          label: 'DeepSeek Flash',
          categories: ['language'],
        },
        {
          providerId: 'volcengine_ark',
          providerName: '火山引擎方舟',
          modelId: 'glm-5-2-260617',
          label: 'GLM',
          categories: ['language'],
        },
      ],
    })
    assert.ok(catalog)
    const next = applyOfficialCatalogToSettings(baseSettings(), catalog)
    const official = next.providers.find(
      (p) => p.id === POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(official?.name, OFFICIAL_PROVIDER_DISPLAY_NAME)
    const ids = official?.models.map((m) => m.id) || []
    assert.ok(ids.includes('deepseek-v4-flash-ga-260731'))
    assert.ok(ids.includes('glm-5-2-260617'))
    assert.ok(!ids.includes('qwen3.5-flash'))
    assert.ok(!ids.includes('qwen3.5-plus'))
    assert.equal(
      next.effortBindings.standard.modelId,
      'deepseek-v4-flash-ga-260731',
    )
  })
})

describe('adoptOfficialAiIfNeeded', () => {
  function emptyByokSettings(): ApiSettings {
    const providers = [createOfficialProvider(['fixture-official']), createByokProvider({})]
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

  it('switches empty BYOK defaults to official after login', () => {
    const next = adoptOfficialAiIfNeeded(emptyByokSettings(), {
      byokUiEnabled: false,
    })
    assert.equal(next.effortBindings.standard.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.effortBindings.turbo.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.aiTransport, 'pocket_proxy')
    assert.equal(
      next.configSets?.local?.bindings?.text?.standard?.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
  })

  it('leaves BYOK alone when 自备密钥 is on', () => {
    const next = adoptOfficialAiIfNeeded(emptyByokSettings(), {
      byokUiEnabled: true,
    })
    assert.equal(next.effortBindings.standard.providerId, 'byok_deepseek')
    assert.equal(next.aiTransport, 'byok')
  })

  it('keeps a BYOK tier that already has a key', () => {
    const next = adoptOfficialAiIfNeeded(baseSettings(), {
      byokUiEnabled: false,
    })
    assert.equal(next.effortBindings.standard.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.effortBindings.siege.providerId, 'byok_deepseek')
    assert.equal(next.effortBindings.siege.modelId, 'deepseek-v4-pro')
  })

  it('force-migrates keyed BYOK bindings to official', () => {
    const next = adoptOfficialAiIfNeeded(baseSettings(), {
      byokUiEnabled: true,
      force: true,
    })
    assert.equal(next.effortBindings.standard.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.effortBindings.siege.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.effortBindings.uncapped.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.aiTransport, 'pocket_proxy')
    assert.equal(
      next.configSets?.local?.bindings?.text?.siege?.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
  })

  it('does not steal a Studio-eligible on-device text binding', () => {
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
    const next = adoptOfficialAiIfNeeded(bound, { force: true })
    assert.equal(next.effortBindings.standard.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(next.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(next.aiTransport, 'ondevice')
  })
})

describe('adoptOwnAiIfOfficialUnavailable', () => {
  it('moves leftover official text bindings onto a keyed own provider', () => {
    const next = adoptOwnAiIfOfficialUnavailable(baseSettings(), {
      officialAvailable: false,
    })
    assert.equal(next.effortBindings.standard.providerId, 'byok_deepseek')
    assert.equal(next.effortBindings.turbo.providerId, 'byok_deepseek')
    assert.equal(next.effortBindings.siege.providerId, 'byok_deepseek')
    assert.equal(next.aiTransport, 'byok')
    assert.equal(next.apiKey, 'sk-byok')
    assert.equal(next.baseUrl, 'https://api.deepseek.com/v1')
    assert.equal(
      next.configSets?.local?.bindings?.text?.standard?.providerId,
      'byok_deepseek',
    )
  })

  it('leaves official bindings when official AI is available', () => {
    const next = adoptOwnAiIfOfficialUnavailable(baseSettings(), {
      officialAvailable: true,
    })
    assert.equal(next.effortBindings.standard.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.aiTransport, 'pocket_proxy')
  })

  it('does not invent an own-key path without a saved key', () => {
    const providers = [createOfficialProvider(['fixture-official']), createByokProvider({})]
    const effortBindings = {
      turbo: {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: 'qwen3.5-flash',
      },
      standard: {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: 'qwen3.5-flash',
      },
      siege: {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: 'qwen3.5-plus',
      },
      uncapped: {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: 'qwen3.5-plus',
      },
    }
    const settings: ApiSettings = {
      providers,
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers, effortBindings }),
    }
    const next = adoptOwnAiIfOfficialUnavailable(settings, {
      officialAvailable: false,
    })
    assert.equal(next.effortBindings.standard.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(next.aiTransport, 'pocket_proxy')
    assert.equal(next.apiKey, '')
  })

  it('does not steal a Studio-eligible on-device text binding', () => {
    const next = adoptOwnAiIfOfficialUnavailable(
      applyLocalSlotBinding(baseSettings(), 'text', 'standard', {
        providerId: ONDEVICE_PROVIDER_ID,
        modelId: ONDEVICE_MODEL_QWEN35_4B_ID,
      }),
      { officialAvailable: false },
    )
    assert.equal(next.effortBindings.standard.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(next.effortBindings.standard.modelId, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(next.effortBindings.turbo.providerId, 'byok_deepseek')
  })
})
