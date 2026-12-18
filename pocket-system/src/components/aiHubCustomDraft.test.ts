import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildCustomProviderDraft,
  customProviderNeedsBaseUrl,
} from './aiHubCustomDraft.ts'

test('自定义提供方默认不预填具体厂商地址与模型', () => {
  const draft = buildCustomProviderDraft('byok_x', '自定义服务')
  assert.equal(draft.baseUrl, '')
  assert.deepEqual(draft.models, [])
  assert.equal(draft.apiKey, '')
  assert.equal(draft.kind, 'chat_completions')
  assert.doesNotMatch(JSON.stringify(draft), /openai|anthropic|gpt-/i)
})

test('消息协议的空服务地址同样提示补全', () => {
  const draft = buildCustomProviderDraft('byok_x', '自定义服务')
  assert.equal(customProviderNeedsBaseUrl({ ...draft, kind: 'messages' }), true)
  assert.equal(
    customProviderNeedsBaseUrl({
      ...draft,
      kind: 'messages',
      baseUrl: 'https://api.anthropic.com',
    }),
    false,
  )
})

test('服务地址为空时提示补全，填写后不再提示', () => {
  const draft = buildCustomProviderDraft('byok_x', '自定义服务')
  assert.equal(customProviderNeedsBaseUrl(draft), true)
  assert.equal(
    customProviderNeedsBaseUrl({ ...draft, baseUrl: '   ' }),
    true,
  )
  assert.equal(
    customProviderNeedsBaseUrl({ ...draft, baseUrl: 'https://x.example/v1' }),
    false,
  )
})
