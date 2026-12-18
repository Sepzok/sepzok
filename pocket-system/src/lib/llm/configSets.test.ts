import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  normalizeEffortBindings,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import {
  configSetsFromEffortBindings,
  ensureConfigSets,
  findDefaultConfigSetId,
  projectEffortBindingsFromConfigSets,
  resolveLocalBinding,
  seedVisualBindingsFromProviders,
} from './configSets.ts'
import { withResolvedModel } from './resolveEffortModel.ts'

function baseSettings(): ApiSettings {
  const byok = createByokProvider({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
  })
  const effortBindings = normalizeEffortBindings(null, [byok])
  const configSets = configSetsFromEffortBindings(effortBindings)
  return {
    providers: [byok],
    effortBindings,
    configSets,
    baseUrl: byok.baseUrl || '',
    apiKey: byok.apiKey || '',
    model: 'deepseek-v4-flash',
    aiTransport: 'byok',
    models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
    effortModels: {
      turbo: 'deepseek-v4-flash',
      standard: 'deepseek-v4-flash',
      siege: 'deepseek-v4-flash',
      uncapped: 'deepseek-v4-flash',
    },
  }
}

describe('configSets migrate + resolve', () => {
  it('migrates effortBindings into a default local set', () => {
    const effortBindings = normalizeEffortBindings(null, [
      createByokProvider({ models: ['deepseek-v4-flash'] }),
    ])
    const sets = configSetsFromEffortBindings(effortBindings)
    assert.equal(findDefaultConfigSetId(sets), 'local')
    assert.equal(sets.local?.isDefault, true)
    const projected = projectEffortBindingsFromConfigSets(sets)
    assert.equal(projected.standard.modelId, effortBindings.standard.modelId)
    assert.equal(sets.local?.bindings?.slm?.turbo?.modelId, 'smollm-135m')
    assert.equal(sets.local?.bindings?.slm?.standard?.modelId, 'qwen35-08b')
    assert.equal(sets.local?.bindings?.slm?.siege?.modelId, 'qwen35-2b')
    assert.equal(sets.local?.bindings?.slm?.uncapped?.modelId, 'qwen35-2b')
  })

  it('resolveLocalBinding uses BYOK key and model baseUrl override', () => {
    const settings = baseSettings()
    const byok = settings.providers[0]!
    byok.models[0] = {
      ...byok.models[0]!,
      baseUrl: 'https://override.example/v1',
    }
    const r = resolveLocalBinding(settings, 'text', 'standard')
    assert.equal(r.aiTransport, 'byok')
    assert.equal(r.apiKey, 'sk-test')
    assert.equal(r.baseUrl, 'https://override.example/v1')
  })

  it('resolveLocalBinding maps pocket_official to pocket_proxy without key', () => {
    const settings = baseSettings()
    settings.providers.push({
      id: POCKET_OFFICIAL_PROVIDER_ID,
      kind: 'pocket_official',
      name: 'Official',
      models: [
        {
          id: 'qwen-flash',
          billingEnabled: false,
          billingMethod: 'cloud_quota',
          categories: ['language', 'visual_understanding'],
        },
      ],
    })
    const sets = ensureDefaultText(
      settings,
      POCKET_OFFICIAL_PROVIDER_ID,
      'qwen-flash',
    )
    settings.configSets = sets
    settings.effortBindings = projectEffortBindingsFromConfigSets(sets)
    const r = resolveLocalBinding(settings, 'text', 'standard')
    assert.equal(r.aiTransport, 'pocket_proxy')
    assert.equal(r.apiKey, '')
    assert.equal(r.baseUrl, '')
    assert.equal(r.modelId, 'qwen-flash')
  })

  it('rejects category mismatch on resolve', () => {
    const byok = createByokProvider({
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-test',
      models: ['deepseek-v4-pro'],
    })
    const settings: ApiSettings = {
      ...baseSettings(),
      providers: [byok],
      effortBindings: normalizeEffortBindings(null, [byok]),
    }
    const sets = {
      local: {
        name: '本地默认',
        isDefault: true,
        bindings: {
          visual_understanding: {
            standard: {
              providerId: byok.id,
              modelId: 'deepseek-v4-pro',
            },
          },
        },
      },
    }
    settings.configSets = sets
    assert.throws(
      () => resolveLocalBinding(settings, 'visual_understanding', 'standard'),
      /不能绑定 visual_understanding|未绑定 visual_understanding/,
    )
  })

  it('findDefaultConfigSetId hard-fails when no isDefault', () => {
    assert.throws(
      () =>
        findDefaultConfigSetId({
          a: { name: 'a', isDefault: false, bindings: {} },
        }),
      /默认配置套/,
    )
  })

  it('withResolvedModel projects configSets into effortBindings', () => {
    const settings = baseSettings()
    const resolved = withResolvedModel(settings, 'standard')
    assert.equal(resolved.model, 'deepseek-v4-flash')
    assert.equal(resolved.aiTransport, 'byok')
    assert.equal(resolved.capability, 'text')
  })

  it('seeds empty visual_understanding from official vision models', () => {
    const settings = baseSettings()
    settings.providers.push({
      id: POCKET_OFFICIAL_PROVIDER_ID,
      kind: 'pocket_official',
      name: 'Official',
      models: [
        {
          id: 'qwen-flash',
          billingEnabled: false,
          billingMethod: 'cloud_quota',
          categories: ['language', 'visual_understanding'],
        },
        {
          id: 'qwen-vision',
          billingEnabled: false,
          billingMethod: 'cloud_quota',
          categories: ['language', 'visual_understanding'],
        },
      ],
    })
    settings.configSets = {
      local: {
        name: '本地默认',
        isDefault: true,
        bindings: {
          text: {
            turbo: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: 'qwen-flash',
            },
            standard: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: 'qwen-flash',
            },
            siege: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: 'qwen-flash',
            },
            uncapped: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: 'qwen-flash',
            },
          },
        },
      },
    }
    const seeded = ensureConfigSets(settings)
    settings.configSets = seeded
    const r = resolveLocalBinding(settings, 'visual_understanding', 'standard')
    assert.equal(r.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.equal(r.modelId, 'qwen-flash')
    assert.equal(r.aiTransport, 'pocket_proxy')
  })

  it('ensureConfigSets reseeds visual after a language-only model was bound', () => {
    const settings = baseSettings()
    settings.providers.push({
      id: POCKET_OFFICIAL_PROVIDER_ID,
      kind: 'pocket_official',
      name: 'Official',
      models: [
        {
          id: 'qwen-flash',
          billingEnabled: false,
          billingMethod: 'cloud_quota',
          categories: ['language', 'visual_understanding'],
        },
      ],
    })
    const byokId = settings.providers[0]!.id
    settings.configSets = {
      local: {
        name: '本地默认',
        isDefault: true,
        bindings: {
          text: {
            turbo: { providerId: byokId, modelId: 'deepseek-v4-flash' },
            standard: { providerId: byokId, modelId: 'deepseek-v4-flash' },
            siege: { providerId: byokId, modelId: 'deepseek-v4-flash' },
            uncapped: { providerId: byokId, modelId: 'deepseek-v4-flash' },
          },
          visual_understanding: {
            turbo: { providerId: byokId, modelId: 'deepseek-v4-pro' },
            standard: { providerId: byokId, modelId: 'deepseek-v4-pro' },
            siege: { providerId: byokId, modelId: 'deepseek-v4-pro' },
            uncapped: { providerId: byokId, modelId: 'deepseek-v4-pro' },
          },
        },
      },
    }
    const seeded = ensureConfigSets(settings)
    assert.equal(
      seeded.local?.bindings?.visual_understanding?.standard?.modelId,
      'qwen-flash',
    )
    assert.equal(
      seeded.local?.bindings?.visual_understanding?.standard?.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
  })

  it('seeds empty visual_understanding from DeepSeek BYOK vision', () => {
    const settings = baseSettings()
    settings.providers = [
      createByokProvider({
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'sk-test',
      }),
    ]
    settings.configSets = configSetsFromEffortBindings(
      normalizeEffortBindings(null, settings.providers),
    )
    const seeded = seedVisualBindingsFromProviders(
      settings,
      settings.configSets || {},
    )
    assert.equal(
      seeded.local?.bindings?.visual_understanding?.standard?.modelId,
      'deepseek-flash',
    )
    assert.equal(
      seeded.local?.bindings?.visual_understanding?.standard?.providerId,
      settings.providers[0]!.id,
    )
  })

  it('does not seed visual when no vision-capable model exists', () => {
    const byok = createByokProvider({
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-test',
      models: ['deepseek-v4-pro'],
    })
    const effortBindings = normalizeEffortBindings(null, [byok])
    const settings: ApiSettings = {
      ...baseSettings(),
      providers: [byok],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      model: 'deepseek-v4-pro',
      models: ['deepseek-v4-pro'],
    }
    const seeded = seedVisualBindingsFromProviders(
      settings,
      settings.configSets || {},
    )
    assert.equal(
      seeded.local?.bindings?.visual_understanding?.standard ?? null,
      null,
    )
    settings.configSets = seeded
    assert.throws(
      () => resolveLocalBinding(settings, 'visual_understanding', 'standard'),
      /未绑定/,
    )
  })

  it('does not overwrite existing visual bindings', () => {
    const settings = baseSettings()
    settings.providers.push({
      id: POCKET_OFFICIAL_PROVIDER_ID,
      kind: 'pocket_official',
      name: 'Official',
      models: [
        {
          id: 'qwen-a',
          billingEnabled: false,
          billingMethod: 'cloud_quota',
          categories: ['language', 'visual_understanding'],
        },
        {
          id: 'qwen-b',
          billingEnabled: false,
          billingMethod: 'cloud_quota',
          categories: ['language', 'visual_understanding'],
        },
      ],
    })
    settings.configSets = {
      local: {
        name: '本地默认',
        isDefault: true,
        bindings: {
          text: {
            standard: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: 'qwen-a',
            },
          },
          visual_understanding: {
            standard: {
              providerId: POCKET_OFFICIAL_PROVIDER_ID,
              modelId: 'qwen-b',
            },
          },
        },
      },
    }
    const seeded = seedVisualBindingsFromProviders(
      settings,
      settings.configSets,
    )
    assert.equal(
      seeded.local?.bindings?.visual_understanding?.standard?.modelId,
      'qwen-b',
    )
  })
})

function ensureDefaultText(
  settings: ApiSettings,
  providerId: string,
  modelId: string,
) {
  return {
    local: {
      name: '本地默认',
      isDefault: true as const,
      bindings: {
        text: {
          turbo: { providerId, modelId },
          standard: { providerId, modelId },
          siege: { providerId, modelId },
          uncapped: { providerId, modelId },
        },
      },
    },
  }
}
