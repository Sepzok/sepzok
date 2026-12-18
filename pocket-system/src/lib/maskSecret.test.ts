import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { maskSecret, secretFilledStatus } from './maskSecret.ts'

describe('maskSecret', () => {
  it('marks empty vs filled clearly', () => {
    assert.deepEqual(secretFilledStatus(''), { filled: false, masked: '' })
    assert.equal(secretFilledStatus('sk-abcdefghijklmnop').filled, true)
    assert.equal(maskSecret('sk-abcdefghijklmnop'), 'sk-…mnop')
    assert.equal(maskSecret('short'), '••••')
  })
})
