import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { runtimeInvokeCapability } from './agent.ts'
import { HOST_SLOTS, registerSlotBackend, resetSlotBackendsForTests } from '../capability/slots.ts'

describe('runtimeInvokeCapability sepzok-image', () => {
  afterEach(() => {
    resetSlotBackendsForTests()
  })

  it('maps image_generation to generate on the host slot', async () => {
    let slotMethod = ''
    registerSlotBackend({
      pluginId: 'image-ondevice-sdcpp',
      slotId: HOST_SLOTS.imageGenerate,
      ready: () => true,
      invoke: async (method, params) => {
        slotMethod = method
        const body = (params as { body?: { prompt?: string } })?.body
        assert.equal(body?.prompt, '一只猫')
        return { pngBase64: 'abc', b64_json: 'abc' }
      },
    })

    const result = (await runtimeInvokeCapability(
      'demo-app',
      'sepzok-image',
      'image_generation',
      { body: { prompt: '一只猫', size: 512 } },
    )) as { pngBase64?: string }

    assert.equal(slotMethod, 'generate')
    assert.equal(result.pngBase64, 'abc')
  })
})
