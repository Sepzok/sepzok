import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isChatReplySlot,
  rewriteHostCapabilitySlot,
  rewriteHostOnDeviceSpace,
} from './hostCapabilitySlotIds.ts'

describe('hostCapabilitySlotIds', () => {
  it('rewrites leftover slm.chat onto chat.reply', () => {
    assert.equal(rewriteHostCapabilitySlot('slm.chat'), 'chat.reply')
    assert.equal(rewriteHostCapabilitySlot('chat.reply'), 'chat.reply')
    assert.equal(isChatReplySlot('slm.chat'), true)
    assert.equal(isChatReplySlot('chat.reply'), true)
    assert.equal(isChatReplySlot('vision.ocr'), false)
  })

  it('rewrites leftover slm.ondevice onto chat.ondevice', () => {
    assert.equal(rewriteHostOnDeviceSpace('slm.ondevice'), 'chat.ondevice')
    assert.equal(rewriteHostOnDeviceSpace('chat.ondevice'), 'chat.ondevice')
  })
})
