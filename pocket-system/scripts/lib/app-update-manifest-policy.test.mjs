import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { attachOptionalUpdatePolicy } from './app-update-manifest-policy.mjs'

describe('attachOptionalUpdatePolicy', () => {
  it('leaves the document unchanged when the fields are absent', () => {
    const doc = { versionCode: 4, force: false }
    attachOptionalUpdatePolicy(doc, { versionCode: 4, notes: '' })
    assert.deepEqual(Object.keys(doc), ['versionCode', 'force'])
  })

  it('writes rollout, minVersionCode, and revoked when they are valid', () => {
    const doc = {}
    attachOptionalUpdatePolicy(doc, {
      rollout: 0,
      minVersionCode: 3,
      revoked: [2, 9],
    })
    assert.deepEqual(doc, { rollout: 0, minVersionCode: 3, revoked: [2, 9] })
  })

  it('treats null as absent', () => {
    const doc = {}
    attachOptionalUpdatePolicy(doc, {
      rollout: null,
      minVersionCode: null,
      revoked: null,
    })
    assert.deepEqual(doc, {})
  })

  it('refuses a rollout outside 0–100', () => {
    assert.throws(
      () => attachOptionalUpdatePolicy({}, { rollout: 101 }),
      /rollout must be an integer from 0 to 100/,
    )
  })

  it('refuses a revoked entry that is not a version code', () => {
    assert.throws(
      () => attachOptionalUpdatePolicy({}, { revoked: ['5'] }),
      /revoked must be an array of version codes/,
    )
  })
})
