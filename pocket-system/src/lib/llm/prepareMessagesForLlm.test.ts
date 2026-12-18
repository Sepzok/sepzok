import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ApiSettings } from '../../types'
import { prepareMessagesForLlm } from './prepareMessagesForLlm.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_SMOLLM_135M_ID,
} from './ondevice/ids.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function settings(partial: Partial<ApiSettings> = {}): ApiSettings {
  return {
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    model: 'deepseek-v4-flash',
    aiTransport: 'byok',
    providers: [],
    effortBindings: {
      turbo: { providerId: 'byok', modelId: 'deepseek-v4-flash' },
      standard: { providerId: 'byok', modelId: 'deepseek-v4-flash' },
      siege: { providerId: 'byok', modelId: 'deepseek-v4-flash' },
      uncapped: { providerId: 'byok', modelId: 'deepseek-v4-flash' },
    },
    ...partial,
  }
}

describe('prepareMessagesForLlm', () => {
  it('passthrough when no images', async () => {
    const messages = [{ role: 'user', content: 'hi' }]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings(),
    })
    assert.deepEqual(out, messages)
  })

  it('keeps multimodal for pocket_proxy vision', async () => {
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'text' as const, text: '描述' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({
        aiTransport: 'pocket_proxy',
        model: 'qwen3.5-flash',
      }),
    })
    assert.equal(Array.isArray(out[0]?.content), true)
    assert.equal(hasImage(out[0]?.content), true)
  })

  it('keeps tool-role multimodal for pocket_proxy vision', async () => {
    const messages = [
      {
        role: 'tool',
        tool_call_id: 't1',
        content: [
          { type: 'text' as const, text: 'run_tests 截图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({
        aiTransport: 'pocket_proxy',
        model: 'qwen3.5-flash',
      }),
    })
    assert.equal(Array.isArray(out[0]?.content), true)
    assert.equal(hasImage(out[0]?.content), true)
  })

  it('strips tool-role screenshots on non-vision models instead of stopping', async () => {
    const messages = [
      {
        role: 'tool',
        tool_call_id: 't1',
        content: [
          { type: 'text' as const, text: 'run_tests 截图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({ model: 'deepseek-v4-pro' }),
    })
    assert.equal(typeof out[0]?.content, 'string')
    assert.match(String(out[0]?.content), /run_tests 截图/)
    assert.match(String(out[0]?.content), /不能识图|省略测试截图/)
    assert.equal(hasImage(out[0]?.content), false)
  })

  it('still omits user images when tool screenshots are also present', async () => {
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'text' as const, text: '看图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
      {
        role: 'tool',
        tool_call_id: 't1',
        content: [
          { type: 'text' as const, text: 'run_tests 截图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({ model: 'deepseek-v4-pro' }),
    })
    assert.equal(hasImage(out[0]?.content), false)
    assert.equal(hasImage(out[1]?.content), false)
    assert.match(String(out[0]?.content), /看图/)
    assert.match(String(out[0]?.content), /不能识图/)
    assert.match(String(out[1]?.content), /省略测试截图/)
  })

  it('omits user images on non-vision models instead of official sidecar', async () => {
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'text' as const, text: '看图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({ model: 'deepseek-v4-pro' }),
    })
    assert.equal(hasImage(out[0]?.content), false)
    assert.match(String(out[0]?.content), /看图/)
    assert.match(String(out[0]?.content), /不能识图|附图/)
    assert.doesNotMatch(String(out[0]?.content), /官方通道|sidecar/)
  })

  it('keeps multimodal for on-device Qwen vision', async () => {
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'text' as const, text: '看图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({
        aiTransport: 'ondevice',
        capability: 'slm',
        model: ONDEVICE_MODEL_QWEN35_08B_ID,
      }),
    })
    assert.equal(Array.isArray(out[0]?.content), true)
    assert.equal(hasImage(out[0]?.content), true)
  })

  it('omits images on text-only on-device models', async () => {
    const messages = [
      {
        role: 'user',
        content: [
          { type: 'text' as const, text: '看图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    const out = await prepareMessagesForLlm({
      messages,
      settings: settings({
        aiTransport: 'ondevice',
        capability: 'slm',
        model: ONDEVICE_MODEL_SMOLLM_135M_ID,
      }),
    })
    assert.equal(hasImage(out[0]?.content), false)
    assert.match(String(out[0]?.content), /不能识图|附图/)
  })
})

function hasImage(content: unknown): boolean {
  return (
    Array.isArray(content) &&
    content.some((p) => p && p.type === 'image_url')
  )
}
