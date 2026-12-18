import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { messageBodyFold, MESSAGE_BODY_PREVIEW_MAX } from './messageBodyFold.ts'

describe('messageBodyFold', () => {
  it('folds long character bodies', () => {
    const long = 'a'.repeat(MESSAGE_BODY_PREVIEW_MAX + 1)
    const fold = messageBodyFold(long)
    assert.equal(fold.needsFold, true)
    assert.equal(fold.clampClass, 'bubble-body-clamp-4')
  })

  it('folds many lines', () => {
    const fold = messageBodyFold('a\nb\nc\nd\ne')
    assert.equal(fold.needsFold, true)
  })

  it('leaves short bodies unfolded', () => {
    assert.equal(messageBodyFold('短回复').needsFold, false)
  })
})
