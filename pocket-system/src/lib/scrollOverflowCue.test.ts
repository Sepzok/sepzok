import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { listHasMoreBelow } from './scrollOverflowCue.ts'

describe('listHasMoreBelow', () => {
  it('is false when content fits', () => {
    assert.equal(listHasMoreBelow(0, 200, 200), false)
    assert.equal(listHasMoreBelow(0, 200, 199), false)
  })

  it('is true when more content sits below', () => {
    assert.equal(listHasMoreBelow(0, 200, 280), true)
    assert.equal(listHasMoreBelow(40, 200, 280), true)
  })

  it('clears once scrolled to the bottom within slack', () => {
    assert.equal(listHasMoreBelow(76, 200, 280), false)
    assert.equal(listHasMoreBelow(80, 200, 280), false)
    assert.equal(listHasMoreBelow(72, 200, 280), true)
  })

  it('rejects empty geometry', () => {
    assert.equal(listHasMoreBelow(0, 0, 100), false)
    assert.equal(listHasMoreBelow(0, 100, 0), false)
  })
})
