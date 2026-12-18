import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyHostLlmTierDefaults,
  maybePrepareLlmCapabilityArgs,
} from './agent.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../llm/aiProviders.ts'
import type { ApiSettings } from '../../types'

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function hostSettings(opts?: {
  textModel?: string
  visualModel?: string
}): ApiSettings {
  const textModel = opts?.textModel ?? 'host-text'
  const visualModel = opts?.visualModel ?? 'host-vision'
  const officialId = POCKET_OFFICIAL_PROVIDER_ID
  return {
    model: textModel,
    aiTransport: 'pocket_proxy',
    baseUrl: '',
    apiKey: '',
    models: [textModel, visualModel],
    effortModels: {
      turbo: textModel,
      standard: textModel,
      siege: textModel,
      uncapped: textModel,
    },
    providers: [
      {
        id: officialId,
        kind: 'pocket_official',
        name: 'Official',
        models: [
          {
            id: textModel,
            billingEnabled: false,
            billingMethod: 'cloud_quota',
            categories: ['language', 'tool_use'],
          },
          {
            id: visualModel,
            billingEnabled: false,
            billingMethod: 'cloud_quota',
            categories: ['language', 'visual_understanding'],
          },
        ],
      },
    ],
    effortBindings: {
      turbo: { providerId: officialId, modelId: textModel },
      standard: { providerId: officialId, modelId: textModel },
      siege: { providerId: officialId, modelId: textModel },
      uncapped: { providerId: officialId, modelId: textModel },
    },
    configSets: {
      local: {
        name: '本地默认',
        isDefault: true,
        bindings: {
          text: {
            turbo: { providerId: officialId, modelId: textModel },
            standard: { providerId: officialId, modelId: textModel },
            siege: { providerId: officialId, modelId: textModel },
            uncapped: { providerId: officialId, modelId: textModel },
          },
          chat: {
            turbo: { providerId: officialId, modelId: 'host-chat' },
            standard: { providerId: officialId, modelId: 'host-chat' },
            siege: { providerId: officialId, modelId: 'host-chat' },
            uncapped: { providerId: officialId, modelId: 'host-chat' },
          },
          visual_understanding: {
            turbo: { providerId: officialId, modelId: visualModel },
            standard: { providerId: officialId, modelId: visualModel },
            siege: { providerId: officialId, modelId: visualModel },
            uncapped: { providerId: officialId, modelId: visualModel },
          },
        },
      },
    },
  } as ApiSettings
}

function byokSettings(model = 'deepseek-chat'): ApiSettings {
  return {
    model,
    aiTransport: 'byok',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'k',
    models: [model],
    effortModels: {
      turbo: model,
      standard: model,
      siege: model,
      uncapped: model,
    },
    providers: [
      {
        id: 'byok',
        kind: 'chat_completions',
        name: 'BYOK',
        models: [
          {
            id: model,
            billingEnabled: false,
            billingMethod: 'byok',
            categories: ['language', 'tool_use'],
          },
        ],
      },
    ],
    effortBindings: {
      turbo: { providerId: 'byok', modelId: model },
      standard: { providerId: 'byok', modelId: model },
      siege: { providerId: 'byok', modelId: model },
      uncapped: { providerId: 'byok', modelId: model },
    },
  } as unknown as ApiSettings
}

describe('applyHostLlmTierDefaults', () => {
  const settings = hostSettings()

  it('injects the dialogue model and capability=chat, not the plus-page Studio model', () => {
    const next = applyHostLlmTierDefaults({ messages: [] }, settings)
    assert.equal(next.capability, 'chat')
    assert.equal(next.model, 'host-chat')
    assert.notEqual(next.model, 'host-text')
    assert.equal(next.tier, undefined)
  })

  it('drops client model names, effort tiers, and Studio capability', () => {
    const next = applyHostLlmTierDefaults(
      { model: 'light-app-wrong', tier: 'siege', capability: 'text' },
      settings,
    )
    assert.equal(next.capability, 'chat')
    assert.equal(next.model, 'host-chat')
    assert.equal(next.tier, undefined)
  })

  it('keeps capability=chat when messages include images', () => {
    const next = applyHostLlmTierDefaults(
      {
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: '看图' },
              { type: 'image_url', image_url: { url: PNG } },
            ],
          },
        ],
        capability: 'visual_understanding',
        model: 'host-text',
      },
      settings,
    )
    assert.equal(next.capability, 'chat')
    assert.equal(next.model, 'host-chat')
    assert.equal(next.tier, undefined)
  })

  it('fills the host BYOK model for dialogue when the client omits it', () => {
    const next = applyHostLlmTierDefaults({ messages: [] }, byokSettings())
    assert.equal(next.capability, 'chat')
    assert.equal(next.model, 'deepseek-chat')
    assert.equal(next.tier, undefined)
  })

  it('drops a client BYOK model name and uses the host standard binding', () => {
    const next = applyHostLlmTierDefaults(
      { model: 'light-app-wrong' },
      byokSettings('deepseek-chat'),
    )
    assert.equal(next.capability, 'chat')
    assert.equal(next.model, 'deepseek-chat')
    assert.equal(next.tier, undefined)
  })
})

describe('maybePrepareLlmCapabilityArgs', () => {
  it('passthrough for non sepzok-llm routes', async () => {
    const args = { query: { q: '1' } }
    const next = await maybePrepareLlmCapabilityArgs(
      'sepzok-web',
      'web_search',
      args,
    )
    assert.equal(next, args)
  })

  it('applies host model defaults for sepzok-llm chat_completions', async () => {
    const next = (await maybePrepareLlmCapabilityArgs(
      'sepzok-llm',
      'chat_completions',
      {
        body: {
          messages: [{ role: 'user', content: 'hi' }],
          tier: 'siege',
        },
      },
    )) as { body: Record<string, unknown> }
    assert.equal(next.body.capability, 'chat')
    assert.equal(next.body.tier, undefined)
    assert.ok(Array.isArray(next.body.messages))
  })
})
