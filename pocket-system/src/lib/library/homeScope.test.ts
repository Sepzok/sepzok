import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseHomeScope } from './homeScope.ts'

describe('HomeScope', () => {
  it('keeps linked; upgrades local and cloud to mine', () => {
    assert.equal(parseHomeScope('linked'), 'linked')
    assert.equal(parseHomeScope('mine'), 'mine')
    assert.equal(parseHomeScope('local'), 'mine')
    assert.equal(parseHomeScope('cloud'), 'mine')
    assert.equal(parseHomeScope(null), 'mine')
    assert.equal(parseHomeScope(''), 'mine')
  })
})
