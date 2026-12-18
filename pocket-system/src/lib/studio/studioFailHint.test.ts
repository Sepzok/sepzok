import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { alreadyHasSoftError, formatStudioErrorCopy } from './studioFailHint.ts'

describe('alreadyHasSoftError', () => {
  it('treats assistant hint or chat with the same soft line as present', () => {
    const soft = '出了点问题，请再试一次。'
    assert.equal(alreadyHasSoftError([], soft), false)
    assert.equal(
      alreadyHasSoftError(
        [{ role: 'assistant', kind: 'hint', content: soft }],
        soft,
      ),
      true,
    )
    assert.equal(
      alreadyHasSoftError(
        [{ role: 'assistant', kind: 'chat', content: soft }],
        soft,
      ),
      true,
    )
    assert.equal(
      alreadyHasSoftError(
        [{ role: 'user', kind: 'chat', content: soft }],
        soft,
      ),
      false,
    )
  })
})

describe('formatStudioErrorCopy', () => {
  it('joins soft copy and technical detail', () => {
    assert.equal(
      formatStudioErrorCopy('出了点问题，请再试一次。', 'TypeError: x is not a function'),
      '出了点问题，请再试一次。\n\nTypeError: x is not a function',
    )
  })

  it('does not copy only the soft line when detail exists', () => {
    const copied = formatStudioErrorCopy('出了点问题，请再试一次。', 'Error: boom\n    at run')
    assert.match(copied, /出了点问题/)
    assert.match(copied, /at run/)
    assert.notEqual(copied, '出了点问题，请再试一次。')
  })
})
