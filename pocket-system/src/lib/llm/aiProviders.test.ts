import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyDefaultByokPreset,
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  migrateLegacyApiSettings,
  normalizeEffortBindings,
  normalizeProvider,
  normalizeProviders,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
  resolveByokHttpWire,
} from './aiProviders.ts'
import {
  ONDEVICE_MODEL_QWEN35_4B_ID,
  ONDEVICE_MODEL_QWEN35_9B_ID,
} from './ondevice/ids.ts'
import { modelHasCategory } from './modelCategories.ts'

describe('aiProviders', () => {
  it('names the official provider 随造官方', () => {
    assert.equal(createOfficialProvider(['fixture-official']).name, '随造官方')
  })

  it('ships an empty official catalog until a channel installs one', () => {
    assert.deepEqual(
      createOfficialProvider().models.map((model) => model.id),
      [],
    )
  })

  it('rewrites persisted Pocket / 造格 official labels', () => {
    for (const name of ['Pocket 官方', '造格官方', 'ZaoGet Official']) {
      const official = normalizeProvider({
        id: POCKET_OFFICIAL_PROVIDER_ID,
        kind: 'pocket_official',
        name,
        models: [{ id: 'qwen3.5-flash' }],
      })
      assert.equal(official?.name, '随造官方', name)
    }
  })

  it('migrates legacy byok settings into providers', () => {
    const { providers, effortBindings } = migrateLegacyApiSettings(
      {
        baseUrl: 'https://api.deepseek.com/v1',
        apiKey: 'sk-x',
        model: 'deepseek-v4-flash',
        aiTransport: 'byok',
        models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
        effortModels: {
          turbo: 'deepseek-v4-flash',
          standard: 'deepseek-v4-flash',
          siege: 'deepseek-v4-pro',
          uncapped: 'deepseek-v4-flash',
        },
      },
      true,
    )
    assert.ok(providers.some((p) => p.kind === 'pocket_official'))
    assert.ok(providers.some((p) => p.kind === 'chat_completions'))
    assert.ok(providers.some((p) => p.kind === 'ondevice'))
    assert.equal(effortBindings.siege.modelId, 'deepseek-v4-pro')
    assert.notEqual(effortBindings.standard.providerId, 'ondevice_local')
    assert.notEqual(effortBindings.siege.providerId, 'ondevice_local')
  })

  it('effort bindings stay within provider models', () => {
    const official = createOfficialProvider(['fixture-official'])
    const byok = createByokProvider({})
    const bindings = normalizeEffortBindings(
      {
        turbo: {
          providerId: POCKET_OFFICIAL_PROVIDER_ID,
          modelId: official.models[0].id,
        },
      },
      [official, byok],
    )
    assert.equal(bindings.turbo.providerId, POCKET_OFFICIAL_PROVIDER_ID)
    assert.ok(
      official.models.some((m) => m.id === bindings.turbo.modelId),
    )
  })

  it('normalizeProvider keeps anthropic kind and default base', () => {
    const p = normalizeProvider({
      id: 'byok_anthropic',
      kind: 'messages',
      name: 'Anthropic',
      apiKey: 'sk-ant-x',
      models: [{ id: 'claude-sonnet-5-5', billingEnabled: true, billingMethod: 'cny_token' }],
    })
    assert.ok(p)
    assert.equal(p!.kind, 'messages')
    assert.equal(p!.baseUrl, 'https://api.anthropic.com')
    assert.equal(resolveByokHttpWire({
      providers: [p!],
      effortBindings: {
        turbo: { providerId: p!.id, modelId: 'claude-sonnet-5-5' },
        standard: { providerId: p!.id, modelId: 'claude-sonnet-5-5' },
        siege: { providerId: p!.id, modelId: 'claude-sonnet-5-5' },
        uncapped: { providerId: p!.id, modelId: 'claude-sonnet-5-5' },
      },
      baseUrl: p!.baseUrl || '',
    }), 'messages')
  })

  it('migrate fills default categories; keeps extra custom byok', () => {
    const { providers } = migrateLegacyApiSettings(
      {
        providers: [
          createOfficialProvider(['fixture-official']),
          createByokProvider({}),
          createByokProvider({
            id: 'byok_custom',
            name: 'Custom',
            baseUrl: 'https://api.openai.com/v1',
            models: ['gpt-6-luna'],
          }),
        ],
      },
      true,
    )
    const normalized = normalizeProviders(providers, true)
    assert.equal(normalized.filter((p) => p.kind === 'chat_completions').length, 2)
    const official = normalized.find((p) => p.kind === 'pocket_official')!
    assert.ok(
      modelHasCategory(official.models[0].categories, 'visual_understanding'),
    )
    const byok = normalized.find((p) => p.id === 'byok_deepseek')!
    assert.deepEqual(byok.models[0].categories, [
      'language',
      'llm',
      'visual_understanding',
      'tool_use',
    ])
    const vision = byok.models.find((m) => m.id === 'deepseek-flash')
    assert.ok(vision)
    assert.ok(modelHasCategory(vision.categories, 'visual_understanding'))
  })

  it('normalizeProviders remaps retired anthropic preset model ids on load', () => {
    const anthropic = {
      id: 'byok_anthropic',
      kind: 'messages' as const,
      name: 'Anthropic',
      baseUrl: 'https://api.anthropic.com',
      apiKey: 'sk-ant',
      models: [
        { id: 'claude-sonnet-4-5' },
        { id: 'claude-opus-4-5' },
        { id: 'claude-haiku-4-5' },
      ],
    }
    const normalized = normalizeProviders(
      [createOfficialProvider(['fixture-official']), anthropic],
      true,
    )
    const provider = normalized.find((p) => p.id === 'byok_anthropic')!
    assert.deepEqual(provider.models.map((m) => m.id), [
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-haiku-5-5',
    ])
    const bindings = normalizeEffortBindings(
      {
        standard: { providerId: 'byok_anthropic', modelId: 'claude-sonnet-4-5' },
      },
      normalized,
    )
    assert.equal(bindings.standard.modelId, 'claude-sonnet-5-5')
    assert.equal(
      provider.models.some((m) => m.id.includes('4-5')),
      false,
    )
  })

  it('applyDefaultByokPreset keeps apiKey and includes vision', () => {
    const providers = [
      createOfficialProvider(['fixture-official']),
      createByokProvider({ apiKey: 'sk-keep', baseUrl: 'https://example.com/v1' }),
    ]
    const next = applyDefaultByokPreset(providers)
    const byok = next.find((p) => p.id === 'byok_deepseek')!
    assert.equal(byok.apiKey, 'sk-keep')
    assert.match(byok.baseUrl || '', /deepseek/)
    assert.ok(
      byok.models.some((m) => m.id === 'deepseek-flash'),
    )
  })

  it('keeps Studio-eligible 4B as the programming transport', () => {
    const official = createOfficialProvider(['fixture-official'])
    const ondevice = createOnDeviceProvider()
    const fourB = ondevice.models.find((m) => m.id === ONDEVICE_MODEL_QWEN35_4B_ID)
    const nineB = ondevice.models.find((m) => m.id === ONDEVICE_MODEL_QWEN35_9B_ID)
    assert.ok(fourB)
    assert.ok(nineB)
    assert.equal(fourB!.supportsTools, true)
    assert.equal(nineB!.supportsTools, true)
    assert.ok(modelHasCategory(fourB!.categories, 'llm'))
    const effortBindings = {
      turbo: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_4B_ID },
      standard: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_4B_ID },
      siege: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_4B_ID },
      uncapped: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_QWEN35_4B_ID },
    }
    const legacy = projectLegacyFields({
      providers: [official, ondevice],
      effortBindings,
    })
    assert.equal(legacy.aiTransport, 'ondevice')
    assert.equal(legacy.model, ONDEVICE_MODEL_QWEN35_4B_ID)
  })
})
