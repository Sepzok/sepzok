import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isInitialHostReconcilePending,
  markInitialHostReconcileComplete,
  resetHostBootstrapForTests,
} from './hostBootstrap.ts'

describe('hostBootstrap', () => {
  it('starts pending until first reconcile completes', () => {
    resetHostBootstrapForTests()
    assert.equal(isInitialHostReconcilePending(), true)
    markInitialHostReconcileComplete()
    assert.equal(isInitialHostReconcilePending(), false)
  })
})
