import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { minePeerMenuDrillDir } from './minePeerMenuDrill.ts'

describe('minePeerMenuDrillDir', () => {
  it('marks deeper stack as forward', () => {
    assert.equal(minePeerMenuDrillDir(0, 1), 'forward')
    assert.equal(minePeerMenuDrillDir(2, 5), 'forward')
  })

  it('marks shallower stack as back', () => {
    assert.equal(minePeerMenuDrillDir(1, 0), 'back')
    assert.equal(minePeerMenuDrillDir(4, 2), 'back')
  })

  it('marks same depth / reset as none', () => {
    assert.equal(minePeerMenuDrillDir(0, 0), 'none')
    assert.equal(minePeerMenuDrillDir(3, 3), 'none')
  })
})
