import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  PRODUCT_REPLICA_PREFS_SUITE,
  productReplicaOwnerEnv,
} from './sepzok-replica-owner-env.mjs'

describe('productReplicaOwnerEnv', () => {
  it('pins data root and stable product prefs suite', () => {
    const env = productReplicaOwnerEnv('/tmp/sepzok-data', {})
    assert.equal(env.SEPZOK_DATA_DIR, '/tmp/sepzok-data')
    assert.equal(env.SEPZOK_PREFS_SUITE, PRODUCT_REPLICA_PREFS_SUITE)
    assert.equal(PRODUCT_REPLICA_PREFS_SUITE, 'sepzok.store.headless.product')
  })

  it('keeps an explicit SEPZOK_PREFS_SUITE override', () => {
    const env = productReplicaOwnerEnv('/data', {
      SEPZOK_PREFS_SUITE: 'custom.suite',
    })
    assert.equal(env.SEPZOK_PREFS_SUITE, 'custom.suite')
  })

  it('rejects Application Support as data root', () => {
    assert.throws(
      () =>
        productReplicaOwnerEnv('/Users/demo/Library/Application Support', {}),
      /Application Support/,
    )
  })
})
