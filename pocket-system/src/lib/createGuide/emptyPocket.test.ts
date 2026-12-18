import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyDaySeed, pickEmptyLine, pickEmptyLineIndex } from '../emptyPocket.ts'

describe('emptyPocket', () => {
  it('seeds by UTC day', () => {
    assert.equal(emptyDaySeed(0), 0)
    assert.equal(emptyDaySeed(86_400_000 - 1), 0)
    assert.equal(emptyDaySeed(86_400_000), 1)
  })

  it('returns 0 when there are no lines', () => {
    assert.equal(pickEmptyLineIndex(0, 9, 1), 0)
    assert.equal(pickEmptyLine([], 9, 1), '')
  })

  it('keeps the first peek stable for a given day, then walks', () => {
    assert.equal(pickEmptyLineIndex(3, 1, 1), 1)
    assert.equal(pickEmptyLineIndex(3, 1, 2), 2)
    assert.equal(pickEmptyLineIndex(3, 1, 3), 0)
    assert.equal(pickEmptyLine(['a', 'b', 'c'], 1, 1), 'b')
  })
})
