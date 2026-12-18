import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { t } from '../../i18n/runtime.ts'
import {
  canUseOnDeviceLlm,
  isOnDeviceChatTokenEvent,
  OnDeviceLlmError,
  requireOnDeviceChatReply,
} from './infer.ts'

const here = dirname(fileURLToPath(import.meta.url))
const inferSrc = readFileSync(join(here, 'infer.ts'), 'utf8')

describe('on-device llm infer bridge', () => {
  it('canUseOnDeviceLlm is false without window', () => {
    assert.equal(canUseOnDeviceLlm(), false)
  })

  it('treats both token event shapes as streaming chunks', () => {
    assert.equal(isOnDeviceChatTokenEvent({ event: 'token', text: '图' }), true)
    assert.equal(
      isOnDeviceChatTokenEvent({ event: 'chat', phase: 'token', text: '里' }),
      true,
    )
    assert.equal(isOnDeviceChatTokenEvent({ event: 'chat', phase: 'done', text: '完' }), false)
    assert.equal(isOnDeviceChatTokenEvent({ event: 'token' }), false)
  })

  it('keeps native load detail off Error.message', () => {
    const err = new OnDeviceLlmError(
      '模型没加载成功，请再试。',
      'ondevice_llm',
      'stage=context id=minicpm5-2b ram=400/1536MB',
    )
    assert.equal(err.message, '模型没加载成功，请再试。')
    assert.match(err.detail || '', /minicpm5-2b/)
    assert.doesNotMatch(err.message, /stage=context/)
  })

  it('throwFrom and waitFor keep native detail instead of downloadFailed', () => {
    assert.match(inferSrc, /parseOnDeviceBridgeError/)
    const throwFrom = inferSrc.slice(inferSrc.indexOf('function throwFrom'))
    const throwBody = throwFrom.slice(0, throwFrom.indexOf('\nexport '))
    assert.match(throwBody, /parsed\.detail/)
    assert.match(throwBody, /parseOnDeviceBridgeError/)
    const waitLoad = inferSrc.slice(inferSrc.indexOf('function waitForOnDeviceLoad'))
    const waitLoadBody = waitLoad.slice(0, waitLoad.indexOf('\nexport '))
    assert.match(waitLoadBody, /parsed\.detail/)
    assert.doesNotMatch(waitLoadBody, /new OnDeviceLlmError\(\s*ev\.error/)
    const waitChat = inferSrc.slice(inferSrc.indexOf('function waitForOnDeviceChat'))
    const waitChatBody = waitChat.slice(0, waitChat.indexOf('\nexport '))
    assert.match(waitChatBody, /parsed\.detail/)
  })

  it('rejects empty and think-only replies', () => {
    assert.equal(requireOnDeviceChatReply('ok'), 'ok')
    assert.throws(() => requireOnDeviceChatReply(''), (err: unknown) => {
      assert.ok(err instanceof OnDeviceLlmError)
      assert.equal(err.code, 'empty_reply')
      assert.equal(err.message, t('errors.soft.emptyModelReply'))
      assert.notEqual(err.message, 'errors.soft.emptyModelReply')
      assert.doesNotMatch(err.message, /连接成功|Connected successfully/)
      return true
    })
    assert.throws(
      () => requireOnDeviceChatReply('   '),
      (err: unknown) => {
        assert.ok(err instanceof OnDeviceLlmError)
        assert.equal((err as OnDeviceLlmError).message, t('errors.soft.emptyModelReply'))
        return true
      },
    )
    assert.match(inferSrc, /return \{ text: requireOnDeviceChatReply\(text\), deviceName \}/)
    assert.match(
      inferSrc,
      /return \{ text: requireOnDeviceChatReply\(text\), deviceName: envDevice \}/,
    )
  })
})
