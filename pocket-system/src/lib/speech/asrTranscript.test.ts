import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sanitizeAsrTranscript } from './asrTranscript.ts'

describe('sanitizeAsrTranscript', () => {
  it('drops caption hallucinations and keeps real replies', () => {
    assert.equal(sanitizeAsrTranscript('谢谢观看'), '')
    assert.equal(sanitizeAsrTranscript('Thanks for watching!'), '')
    assert.equal(sanitizeAsrTranscript('字幕志愿者 杨超越'), '')
    assert.equal(sanitizeAsrTranscript('（音乐）'), '')
    assert.equal(sanitizeAsrTranscript('<|zh|>'), '')
    assert.equal(sanitizeAsrTranscript('谢谢'), '谢谢')
    assert.equal(sanitizeAsrTranscript('嗯'), '嗯')
    assert.equal(sanitizeAsrTranscript('提醒我买菜'), '提醒我买菜')
    assert.equal(sanitizeAsrTranscript('Thank you'), 'Thank you')
    assert.equal(sanitizeAsrTranscript('subscribe'), 'subscribe')
  })
})
