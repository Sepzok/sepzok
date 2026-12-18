import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  OPENAI_CHAT_COMPLETIONS_PATH,
  openaiChatCompletionsUrl,
  openaiChatHeaders,
  postOpenAiChat,
} from '../web/wire.ts'

describe('openaiChatCompletionsUrl', () => {
  it('appends the chat path to a versioned base', () => {
    assert.equal(
      openaiChatCompletionsUrl('https://api.example/v1'),
      'https://api.example/v1/chat/completions',
    )
  })

  it('keeps a base that already ends at the chat path', () => {
    assert.equal(
      openaiChatCompletionsUrl('https://gw.example/v1/chat/completions'),
      'https://gw.example/v1/chat/completions',
    )
  })

  it('uses the shared path constant', () => {
    assert.equal(OPENAI_CHAT_COMPLETIONS_PATH, '/chat/completions')
  })
})

describe('postOpenAiChat', () => {
  it('posts bearer JSON to the chat path', async () => {
    let seen = ''
    let auth = ''
    const result = await postOpenAiChat({
      baseUrl: 'https://api.example/v1/',
      apiKey: 'sk-test',
      body: { model: 'm', messages: [] },
      fetchImpl: async (url, init) => {
        seen = String(url)
        auth = String((init?.headers as Record<string, string>).Authorization)
        return new Response('{"ok":true}', { status: 200 })
      },
    })
    assert.equal(seen, 'https://api.example/v1/chat/completions')
    assert.equal(auth, 'Bearer sk-test')
    assert.equal(openaiChatHeaders('sk-test').Authorization, 'Bearer sk-test')
    assert.equal(result.status, 200)
    assert.equal(result.text, '{"ok":true}')
  })
})
