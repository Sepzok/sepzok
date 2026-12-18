import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { extractJsonObject } from './tierPreflight.ts'

describe('extractJsonObject', () => {
  it('parses bare and noisy JSON', () => {
    const bare = extractJsonObject(
      '{"tier":"standard","estTurns":15,"reason":"x","scopeClear":false}',
    )
    assert.equal(bare?.tier, 'standard')
    const noisy = extractJsonObject(
      '好的\n{"tier":"turbo","estTurns":3,"reason":"问答","scopeClear":true}\n',
    )
    assert.equal(noisy?.tier, 'turbo')
  })

  it('returns null on empty or non-object text', () => {
    assert.equal(extractJsonObject(''), null)
    assert.equal(extractJsonObject('no braces'), null)
  })
})
