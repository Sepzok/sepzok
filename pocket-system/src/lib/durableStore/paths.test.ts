import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertSafeRelPath, joinRel, parentRel } from './paths.ts'

describe('durableStore paths', () => {
  it('rejects traversal and empty segments', () => {
    assert.throws(() => assertSafeRelPath('..'), /invalid durable path/)
    assert.throws(() => assertSafeRelPath('../x'), /invalid durable path/)
    assert.throws(() => assertSafeRelPath('apps/../x'), /invalid durable path/)
    assert.throws(() => assertSafeRelPath(''), /invalid durable path/)
    assert.throws(() => assertSafeRelPath('/'), /invalid durable path/)
  })

  it('joins and parents inside the jail', () => {
    assert.equal(joinRel('apps', 'a', 'meta.json'), 'apps/a/meta.json')
    assert.equal(parentRel('apps/a/meta.json'), 'apps/a')
    assert.equal(parentRel('index.json'), null)
  })
})
