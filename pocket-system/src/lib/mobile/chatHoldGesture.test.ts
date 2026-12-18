import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  armChatHold,
  beginChatHoldPress,
  chatHoldShouldCancelBeforeArm,
  moveChatHold,
  resolveChatHoldRelease,
} from './chatHoldGesture.ts'

describe('chatHoldGesture', () => {
  it('arms after threshold and opens only when released outside hit', () => {
    let s = beginChatHoldPress(1, 10, 10, { kind: 'voice' })
    assert.equal(s.phase, 'pressing')
    s = armChatHold(s)
    assert.equal(s.phase, 'armed')
    const hit = { left: 0, right: 100, top: 500, bottom: 560 }
    s = moveChatHold(s, 20, 20, hit)
    assert.equal(s.phase, 'dragging')
    assert.deepEqual(resolveChatHoldRelease(s), {
      action: 'open_only',
      target: { kind: 'voice' },
    })
  })

  it('voice_armed when finger is in input hit', () => {
    let s = beginChatHoldPress(1, 10, 10, { kind: 'app', appId: 'a1' })
    s = armChatHold(s)
    const hit = { left: 0, right: 200, top: 500, bottom: 580 }
    s = moveChatHold(s, 50, 540, hit)
    assert.equal(s.phase, 'voice_armed')
    assert.deepEqual(resolveChatHoldRelease(s), {
      action: 'open_voice',
      target: { kind: 'app', appId: 'a1' },
    })
  })

  it('cancels before arm when moved too far', () => {
    const s = beginChatHoldPress(1, 0, 0, { kind: 'voice' })
    assert.equal(chatHoldShouldCancelBeforeArm(s, 40, 0), true)
    assert.equal(chatHoldShouldCancelBeforeArm(s, 4, 4), false)
  })

  it('pressing release is cancel', () => {
    const s = beginChatHoldPress(1, 0, 0, { kind: 'voice' })
    assert.deepEqual(resolveChatHoldRelease(s), { action: 'cancel' })
  })

  it('bottom press is already in the input when the hold completes', () => {
    let s = beginChatHoldPress(1, 180, 800, { kind: 'voice' }, true)
    s = armChatHold(s)
    assert.equal(s.phase, 'voice_armed')
    assert.deepEqual(resolveChatHoldRelease(s), {
      action: 'open_voice',
      target: { kind: 'voice' },
    })
    const composer = { left: 12, right: 378, top: 760, bottom: 844 }
    s = moveChatHold(s, 180, 820, null)
    assert.equal(s.phase, 'voice_armed')
    s = moveChatHold(s, 180, 820, composer)
    assert.equal(s.phase, 'voice_armed')
    s = moveChatHold(s, 180, 400, composer)
    assert.equal(s.phase, 'dragging')
  })
})
