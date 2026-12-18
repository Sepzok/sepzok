import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createByokProvider, createOfficialProvider } from './aiProviders.ts'
import {
  byokPresetHostLabel,
  ensureByokPresetProvider,
  isCustomByokProvider,
  remapRetiredByokModelId,
  switchByokProviderProtocol,
  visibleByokPresets,
  type ByokPresetCatalogEntry,
} from './byokPresetCatalog.ts'
import { BYOK_PRESETS } from './presets.generated.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function entry(patch: Partial<ByokPresetCatalogEntry> & Pick<ByokPresetCatalogEntry, 'pluginId' | 'name' | 'providerId'>): ByokPresetCatalogEntry {
  return {
    default: false,
    baseUrl: 'https://api.example.com/v1',
    hostIncludes: 'api.example.com',
    protocol: 'chat_completions',
    models: ['model-a'],
    defaultModel: 'model-a',
    visionModel: 'model-a',
    proModel: 'model-a',
    aliases: {},
    ...patch,
  }
}

describe('byok preset catalog', () => {
  it('lists bundled presets and omits a plugin the build did not install', () => {
    const presets = [
      entry({
        pluginId: 'ai-preset-openai',
        name: 'OpenAI',
        providerId: 'byok_openai',
        protocol: 'chat_completions',
      }),
      entry({
        pluginId: 'ai-preset-deepseek',
        name: 'DeepSeek',
        providerId: 'byok_deepseek',
        default: true,
      }),
      entry({
        pluginId: 'ai-preset-anthropic',
        name: 'Anthropic',
        providerId: 'byok_anthropic',
        protocol: 'messages',
      }),
      entry({
        pluginId: 'ai-preset-absent',
        name: 'Absent',
        providerId: 'byok_absent',
      }),
    ]
    const visible = visibleByokPresets(
      presets,
      (pluginId) => pluginId !== 'ai-preset-absent',
    )
    assert.deepEqual(
      visible.map((preset) => preset.pluginId),
      ['ai-preset-deepseek', 'ai-preset-anthropic', 'ai-preset-openai'],
    )
  })

  it('opens an existing preset provider without rewriting user fields', () => {
    const existing = createByokProvider({
      id: 'byok_openai',
      name: 'My OpenAI',
      apiKey: 'sk-keep',
      baseUrl: 'https://custom.example/v1',
      models: ['my-model'],
    })
    const before = [createOfficialProvider(['fixture-official']), existing]
    const preset = entry({
      pluginId: 'ai-preset-openai',
      name: 'OpenAI',
      providerId: 'byok_openai',
      baseUrl: 'https://api.openai.com/v1',
      models: ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra'],
    })
    const opened = ensureByokPresetProvider(before, preset)
    assert.equal(opened.created, false)
    assert.equal(opened.providerId, 'byok_openai')
    assert.equal(opened.providers, before)
    assert.equal(existing.apiKey, 'sk-keep')
    assert.equal(existing.baseUrl, 'https://custom.example/v1')
    assert.equal(existing.name, 'My OpenAI')
    assert.deepEqual(existing.models.map((model) => model.id), ['my-model'])
  })

  it('creates a missing preset provider once, with that preset id', () => {
    const official = createOfficialProvider(['fixture-official'])
    const custom = createByokProvider({
      id: 'byok_custom',
      name: 'Mine',
      apiKey: 'sk-user',
      baseUrl: 'https://user.example/v1',
    })
    const preset = entry({
      pluginId: 'ai-preset-anthropic',
      name: 'Anthropic',
      providerId: 'byok_anthropic',
      protocol: 'messages',
      baseUrl: 'https://api.anthropic.com',
      models: ['claude-sonnet-5-5'],
    })
    const created = ensureByokPresetProvider([official, custom], preset)
    assert.equal(created.created, true)
    assert.equal(created.providers[0], official)
    assert.equal(created.providers[1], custom)
    assert.equal(custom.apiKey, 'sk-user')
    const added = created.providers[2]
    assert.equal(added?.id, 'byok_anthropic')
    assert.equal(added?.kind, 'messages')
    assert.equal(added?.baseUrl, 'https://api.anthropic.com')
    assert.equal(added?.apiKey, '')
    assert.deepEqual(added?.models.map((model) => model.id), ['claude-sonnet-5-5'])
    const again = ensureByokPresetProvider(created.providers, preset)
    assert.equal(again.created, false)
    assert.equal(again.providers, created.providers)
    assert.equal(created.providers.filter((provider) => provider.id === 'byok_anthropic').length, 1)
  })

  it('switches protocol without rewriting a filled address, key, or user models', () => {
    const provider = createByokProvider({
      id: 'byok_custom',
      name: 'Mine',
      apiKey: 'sk-keep',
      baseUrl: 'https://user.example/v1',
      models: ['user-model'],
    })
    const switched = switchByokProviderProtocol(provider, 'messages', {
      chat_completions: ['default-chat'],
      messages: ['default-messages'],
    })
    assert.equal(switched.kind, 'messages')
    assert.equal(switched.baseUrl, 'https://user.example/v1')
    assert.equal(switched.apiKey, 'sk-keep')
    assert.equal(switched.name, 'Mine')
    assert.deepEqual(switched.models.map((model) => model.id), ['user-model'])
    assert.equal(provider.kind, 'chat_completions')
  })

  it('replaces only model ids that still match the previous protocol default', () => {
    const provider = createByokProvider({
      id: 'byok_custom',
      apiKey: 'sk-keep',
      baseUrl: 'https://user.example/v1',
      models: ['default-chat'],
    })
    const switched = switchByokProviderProtocol(provider, 'messages', {
      chat_completions: ['default-chat'],
      messages: ['default-messages'],
    })
    assert.deepEqual(switched.models.map((model) => model.id), ['default-messages'])
    assert.equal(switched.baseUrl, provider.baseUrl)
    assert.equal(switched.apiKey, provider.apiKey)
  })

  it('reads the host from the preset address', () => {
    assert.equal(byokPresetHostLabel('https://api.anthropic.com'), 'api.anthropic.com')
    assert.equal(byokPresetHostLabel('https://api.openai.com/v1'), 'api.openai.com')
    assert.equal(byokPresetHostLabel('not a url'), '')
  })

  it('remaps retired model ids using preset aliases for that providerId', () => {
    const anthropic = BYOK_PRESETS.find((preset) => preset.providerId === 'byok_anthropic')
    assert.ok(anthropic)
    assert.equal(
      remapRetiredByokModelId('claude-sonnet-4-5', 'byok_anthropic', BYOK_PRESETS),
      'claude-sonnet-5-5',
    )
    assert.equal(
      remapRetiredByokModelId('claude-sonnet-4-5', 'byok_openai', BYOK_PRESETS),
      'claude-sonnet-4-5',
    )
    assert.deepEqual(anthropic!.models, [
      'claude-haiku-5-5',
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-fable-5-2',
    ])
    assert.equal(anthropic!.defaultModel, 'claude-sonnet-5-5')
    const openai = BYOK_PRESETS.find((preset) => preset.providerId === 'byok_openai')
    assert.ok(openai)
    assert.deepEqual(openai!.models, [
      'gpt-6-luna',
      'gpt-6.2-sol',
      'gpt-6.2-astra',
    ])
    assert.equal(openai!.defaultModel, 'gpt-6-luna')
    assert.deepEqual(openai!.aliases, {})
  })

  it('generated catalog matches presets installed by a channel', () => {
    const installed = new Set<string>()
    const channelDir = join(root, 'channels')
    for (const name of readdirSync(channelDir)) {
      if (!name.endsWith('.json')) continue
      const channel = JSON.parse(readFileSync(join(channelDir, name), 'utf8')) as {
        plugins?: string[]
      }
      for (const id of channel.plugins || []) {
        if (id.startsWith('ai-preset-')) installed.add(id)
      }
    }
    const listed = BYOK_PRESETS.map((preset) => preset.pluginId)
    assert.deepEqual([...listed].sort(), [...installed].sort())
    assert.equal(new Set(BYOK_PRESETS.map((preset) => preset.providerId)).size, BYOK_PRESETS.length)
    const visible = visibleByokPresets(BYOK_PRESETS, () => true)
    assert.deepEqual(visible.map((preset) => preset.name), ['DeepSeek', 'Anthropic', 'OpenAI'])
    for (const rel of [
      'src/components/AiHubPanel.tsx',
      'src/lib/llm/aiProviders.ts',
      'src/lib/llm/byokPresetCatalog.ts',
    ]) {
      const text = readFileSync(join(root, rel), 'utf8')
      assert.equal(text.includes('plugins/ai-preset-'), false, rel)
    }
    const generated = readFileSync(join(root, 'src/lib/llm/presets.generated.ts'), 'utf8')
    assert.equal(generated.includes('plugins/ai-preset-absent'), false)
    assert.equal(isCustomByokProvider('byok_custom', BYOK_PRESETS), true)
    assert.equal(isCustomByokProvider('byok_openai', BYOK_PRESETS), false)
  })
})
