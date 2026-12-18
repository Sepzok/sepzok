import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { llmAllowsOffline } from './chatClient.ts'
import { ONDEVICE_MODEL_MINICPM5_2B_ID } from './llm/ondevice/ids.ts'

describe('llmAllowsOffline', () => {
  it('allows on-device transport or a Studio on-device model id', () => {
    assert.equal(llmAllowsOffline({ aiTransport: 'ondevice', model: 'x' } as never), true)
    assert.equal(
      llmAllowsOffline({
        aiTransport: 'pocket_proxy',
        model: ONDEVICE_MODEL_MINICPM5_2B_ID,
      } as never),
      true,
    )
    assert.equal(
      llmAllowsOffline({
        aiTransport: 'off',
        model: 'qwen-plus',
        apiKey: 'sk-test',
        providers: [],
      } as never),
      false,
    )
    assert.equal(llmAllowsOffline(undefined), false)
  })
})
