import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatPointCount } from './formatPointCount.ts'

describe('formatPointCount', () => {
  it('divides the stored points by 1000 for display', () => {
    assert.equal(formatPointCount(5_000_000), '5,000')
    assert.equal(formatPointCount(16_000_000), '16,000')
    assert.equal(formatPointCount(20_000_000), '20,000')
    assert.equal(formatPointCount(60_000_000), '60,000')
    assert.equal(formatPointCount(200_000_000), '200,000')
  })

  it('keeps one decimal for small amounts', () => {
    assert.equal(formatPointCount(500), '0.5')
    assert.equal(formatPointCount(100_000), '100')
    assert.equal(formatPointCount(700_000), '700')
  })

  it('shows zero and negatives', () => {
    assert.equal(formatPointCount(0), '0')
    assert.equal(formatPointCount(-2_000), '-2')
  })

  it('returns ? for non-finite input', () => {
    assert.equal(formatPointCount(Number.NaN), '?')
  })
})
