import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import { generateHostImage, isImageGenerationReady } from './imageGeneration.ts'

function settingsWithoutImageSlot(): ApiSettings {
  return {
    providers: [
      {
        id: 'byok',
        kind: 'chat_completions',
        name: 'BYOK',
        baseUrl: 'https://api.example.com/v1',
        apiKey: 'sk-test',
        models: [
          {
            id: 'chat-model',
            label: 'chat',
            billingEnabled: false,
            billingMethod: 'cny_token',
          },
        ],
      },
    ],
    effortBindings: {
      turbo: { providerId: 'byok', modelId: 'chat-model' },
      standard: { providerId: 'byok', modelId: 'chat-model' },
      siege: { providerId: 'byok', modelId: 'chat-model' },
      uncapped: { providerId: 'byok', modelId: 'chat-model' },
    },
    configSets: {
      local: {
        name: '本地',
        isDefault: true,
        bindings: {
          text: {
            standard: { providerId: 'byok', modelId: 'chat-model' },
          },
          image_generation: {
            standard: null,
            economy: null,
            premium: null,
          },
        },
      },
    },
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-test',
    model: 'chat-model',
    aiTransport: 'byok',
  }
}

describe('imageGeneration slot', () => {
  it('is not ready when the image_generation slot is empty', () => {
    assert.equal(isImageGenerationReady(settingsWithoutImageSlot()), false)
  })

  it('fails honestly and does not fall back to the chat model', async () => {
    await assert.rejects(
      () => generateHostImage(settingsWithoutImageSlot(), '红点', 128),
      /设置里还没有指定图像生成模型/,
    )
  })
})

describe('image provider isolation', () => {
  it('never borrows the dialogue key or address from another provider', async (ctx) => {
    const settings = settingsWithoutImageSlot()
    const provider = { ...settings.providers[0]!, id: 'image', apiKey: '', baseUrl: 'https://images.invalid' }
    provider.models = [{ ...provider.models[0]!, id: 'canvas', categories: ['image_generation'] }]
    settings.providers.push(provider)
    settings.configSets!.local!.bindings.image_generation!.standard = { providerId: 'image', modelId: 'canvas' }
    settings.aiTransport = 'pocket_proxy'
    assert.equal(isImageGenerationReady(settings), false)
    await assert.rejects(generateHostImage(settings, 'image', 128), /配置不完整/)
    provider.apiKey = 'sample'
    provider.baseUrl = ''
    assert.equal(isImageGenerationReady(settings), false)
    await assert.rejects(generateHostImage(settings, 'image', 128), /配置不完整/)
    provider.baseUrl = 'https://images.invalid'
    assert.equal(isImageGenerationReady(settings), true)
    ctx.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      assert.equal(url, 'https://images.invalid/images/generations')
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer sample')
      assert.equal(JSON.parse(String(init.body)).model, 'canvas')
      return new Response('test', { status: 400 })
    })
    await assert.rejects(generateHostImage(settings, 'image', 128), /出图失败 400/)
  })
})
