import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { deriveMotion } from './createPageMotion.ts'

describe('deriveMotion', () => {
  it('maps dialogue ↔ make and make-internal switches', () => {
    assert.equal(deriveMotion('process', 'process'), 'none')
    assert.equal(deriveMotion('plan', 'plan'), 'none')

    assert.equal(deriveMotion('process', 'plan'), 'tab-forward')
    assert.equal(deriveMotion('process', 'idea'), 'tab-forward')
    assert.equal(deriveMotion('process', 'preview'), 'tab-forward')
    assert.equal(deriveMotion('process', 'history'), 'tab-forward')

    assert.equal(deriveMotion('plan', 'process'), 'tab-back')
    assert.equal(deriveMotion('idea', 'process'), 'tab-back')
    assert.equal(deriveMotion('preview', 'process'), 'tab-back')

    assert.equal(deriveMotion('plan', 'preview'), 'step')
    assert.equal(deriveMotion('preview', 'history'), 'step')
    assert.equal(deriveMotion('idea', 'plan'), 'step')
    assert.equal(deriveMotion('history', 'idea'), 'step')
    assert.equal(deriveMotion('plan', 'history'), 'step')
  })
})