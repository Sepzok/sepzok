import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  appNameKey,
  claimsAppName,
  planDuplicateRenames,
  uniqueAppName,
  withStoredName,
} from './appNames.ts'

const keys = (...names: string[]) => new Set(names.map(appNameKey))

describe('uniqueAppName', () => {
  it('keeps a free name and numbers a taken one from 2', () => {
    assert.equal(uniqueAppName('记账', keys()), '记账')
    assert.equal(uniqueAppName('记账', keys('记账')), '记账 2')
    assert.equal(uniqueAppName('记账', keys('记账', '记账 2')), '记账 3')
  })

  it('compares case-insensitively and ignores surrounding spaces', () => {
    assert.equal(uniqueAppName('Notes', keys('notes ')), 'Notes 2')
  })

  it('replaces an existing trailing number instead of stacking', () => {
    assert.equal(uniqueAppName('记账 2', keys('记账 2')), '记账 3')
  })

  it('leaves an empty name alone', () => {
    assert.equal(uniqueAppName('  ', keys('')), '  ')
  })
})

describe('claimsAppName', () => {
  const base = { id: 'a1' }
  it('only visible, active, non-home, non-trial, committed apps compete', () => {
    assert.equal(claimsAppName(base), true)
    assert.equal(claimsAppName({ ...base, role: 'home' }), false)
    assert.equal(claimsAppName({ ...base, archivedAt: 1 }), false)
    assert.equal(claimsAppName({ ...base, createPending: true }), false)
    assert.equal(claimsAppName({ id: 'trial__ledger' }), false)
  })
})

describe('planDuplicateRenames', () => {
  const row = (id: string, name: string, createdAt: number, extra = {}) => ({
    id,
    name,
    createdAt,
    ...extra,
  })

  it('oldest keeps the name; later ones are numbered and never take a held name', () => {
    const plan = planDuplicateRenames([
      row('c', '记账', 3),
      row('a', '记账', 1),
      row('b', '记账', 2),
      row('d', '记账 2', 4),
    ])
    assert.deepEqual(plan, [
      { id: 'b', name: '记账 3' },
      { id: 'c', name: '记账 4' },
    ])
  })

  it('ignores archived, trial and home rows', () => {
    const plan = planDuplicateRenames([
      row('a', '记账', 1),
      row('b', '记账', 2, { archivedAt: 5 }),
      row('trial__x', '记账', 3),
      row('h', '记账', 4, { role: 'home' }),
    ])
    assert.deepEqual(plan, [])
  })
})

describe('withStoredName', () => {
  it('returns the same object when the name is kept', () => {
    const app = { name: 'a' }
    assert.equal(withStoredName(app, { name: 'a' }), app)
  })
  it('carries the stored name when it differs', () => {
    assert.deepEqual(withStoredName({ name: 'a', x: 1 }, { name: 'a 2' }), {
      name: 'a 2',
      x: 1,
    })
  })
})
