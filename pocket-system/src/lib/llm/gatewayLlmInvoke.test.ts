import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  chatCompletionsInvokeArgs,
  extractAssistantContent,
  SEPZOK_LLM_CONNECTION,
  unwrapChatInvokeData,
} from './gatewayLlmInvoke.ts'
import { HOST_SETTINGS_PRINCIPAL } from '../gateway/principal.ts'

describe('gatewayLlmInvoke', () => {
  it('uses host:settings principal and sepzok-llm connection', () => {
    assert.equal(HOST_SETTINGS_PRINCIPAL, 'host:settings')
    assert.equal(SEPZOK_LLM_CONNECTION, 'sepzok-llm')
  })

  it('chatCompletionsInvokeArgs matches aiBridge body wrapper', () => {
    const args = chatCompletionsInvokeArgs({
      messages: [{ role: 'user', content: 'hi' }],
      model: 'qwen35-08b',
    })
    assert.deepEqual(args.body, {
      messages: [{ role: 'user', content: 'hi' }],
      model: 'qwen35-08b',
    })
  })

  it('unwrapChatInvokeData reads assistant content envelope', () => {
    const data = unwrapChatInvokeData({
      ok: true,
      result: {
        data: {
          choices: [{ message: { content: 'ok' } }],
        },
      },
    })
    assert.equal(extractAssistantContent(data), 'ok')
  })
})
