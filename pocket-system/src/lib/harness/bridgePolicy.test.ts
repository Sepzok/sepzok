import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  filterSessionsForCallerApp,
  HARNESS_RULES_HOST_ONLY,
  handleHarnessBridgeRequest,
  maybeInjectHarnessIntoCapabilityArgs,
} from './bridge.ts'
import { isHarnessSystemMessage } from './inject.ts'

describe('filterSessionsForCallerApp', () => {
  it('keeps only matching appId', () => {
    const sessions = [
      { id: '1', appId: 'a' },
      { id: '2', appId: 'b' },
      { id: '3', appId: 'a' },
    ]
    assert.deepEqual(filterSessionsForCallerApp(sessions, 'a'), [
      { id: '1', appId: 'a' },
      { id: '3', appId: 'a' },
    ])
  })
})

describe('handleHarnessBridgeRequest policy', () => {
  it('listRules returns empty for iframe', async () => {
    const out = await handleHarnessBridgeRequest('app-a', {
      source: 'sepzap-harness',
      type: 'request',
      id: 1,
      method: 'listRules',
    })
    assert.deepEqual(out, [])
  })

  it('getEnabledRulesText returns empty text for iframe', async () => {
    const out = await handleHarnessBridgeRequest('app-a', {
      source: 'sepzap-harness',
      type: 'request',
      id: 2,
      method: 'getEnabledRulesText',
    })
    assert.deepEqual(out, { text: '' })
  })

  it('updateRule / deleteRule throw host-only', async () => {
    await assert.rejects(
      () =>
        handleHarnessBridgeRequest('app-a', {
          source: 'sepzap-harness',
          type: 'request',
          id: 3,
          method: 'updateRule',
          params: { id: 'r1', title: 'x' },
        }),
      (err: Error) => {
        assert.match(err.message, /harness_rules_host_only/)
        assert.equal(err.message, HARNESS_RULES_HOST_ONLY)
        return true
      },
    )
    await assert.rejects(
      () =>
        handleHarnessBridgeRequest('app-a', {
          source: 'sepzap-harness',
          type: 'request',
          id: 4,
          method: 'deleteRule',
          params: { id: 'r1' },
        }),
      /harness_rules_host_only/,
    )
  })
})

describe('maybeInjectHarnessIntoCapabilityArgs', () => {
  it('passes through non ai-chat / non chat_completions', async () => {
    const args = { body: { messages: [{ role: 'user', content: 'hi' }] } }
    const out = await maybeInjectHarnessIntoCapabilityArgs(
      'app-x',
      'sepzok-llm',
      'other',
      args,
    )
    assert.equal(out, args)
  })

  it('passes through wrong connectionId unchanged', async () => {
    const args = { body: { messages: [{ role: 'user', content: 'hi' }] } }
    const out = await maybeInjectHarnessIntoCapabilityArgs(
      'app-x',
      'other-conn',
      'chat_completions',
      args,
    )
    assert.equal(out, args)
  })
})

describe('harness multimodal content flatten', () => {
  it('flattenToText keeps text from parts without wiping images', async () => {
    const { flattenToText } = await import('../llm/messageContent.ts')
    const text = flattenToText([
      { type: 'text', text: '看图' },
      {
        type: 'image_url',
        image_url: { url: 'data:image/png;base64,AAAA' },
      },
    ])
    assert.match(text, /看图/)
    assert.match(text, /图片/)
  })
})

describe('isHarnessSystemMessage', () => {
  it('detects harness marker', () => {
    assert.ok(isHarnessSystemMessage('## 本机 Harness 习得规则\nfoo'))
    assert.ok(!isHarnessSystemMessage('regular system'))
  })
})
