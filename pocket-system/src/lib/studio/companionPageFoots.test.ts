import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  getCompanionPageFoot,
  getCompanionPageFootsRevision,
  registerCompanionPageFoot,
  resetCompanionPageFootsForTests,
  subscribeCompanionPageFoots,
} from './companionPageFoots.ts'

describe('companion page foots', () => {
  afterEach(() => resetCompanionPageFootsForTests())

  it('serves the registered foot, bumps the revision, and is gone after undo', () => {
    let heard = 0
    const stop = subscribeCompanionPageFoots(() => {
      heard += 1
    })
    const rev = getCompanionPageFootsRevision()
    const undo = registerCompanionPageFoot('p', () => 'foot')
    assert.equal(getCompanionPageFoot('p'), 'foot')
    assert.ok(getCompanionPageFootsRevision() > rev)
    assert.equal(getCompanionPageFoot('other'), null)
    undo()
    assert.equal(getCompanionPageFoot('p'), null)
    assert.ok(heard >= 2)
    stop()
  })

  it('an older registration cannot undo a newer one', () => {
    const first = registerCompanionPageFoot('p', () => 'one')
    registerCompanionPageFoot('p', () => 'two')
    first()
    assert.equal(getCompanionPageFoot('p'), 'two')
  })
})
