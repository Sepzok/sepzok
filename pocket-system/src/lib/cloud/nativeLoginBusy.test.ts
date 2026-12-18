import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  commitSessionNavigationAfterLogin,
  shouldClearLoginBusyAfterAttempt,
  shouldClearLoginBusyForNativeOutcome,
} from './nativeLoginBusy.ts'

describe('nativeLoginBusy', () => {
  it('retains busy when session navigation has started', () => {
    assert.equal(shouldClearLoginBusyAfterAttempt(true), false)
    assert.equal(shouldClearLoginBusyAfterAttempt(false), true)
  })

  it('keeps busy on signed-in when reload is pending', () => {
    assert.equal(
      shouldClearLoginBusyForNativeOutcome('signed-in', true),
      false,
    )
    assert.equal(
      shouldClearLoginBusyForNativeOutcome('signed-in', false),
      true,
    )
  })

  it('clears busy on failure outcomes even without navigation', () => {
    assert.equal(
      shouldClearLoginBusyForNativeOutcome('cancelled', false),
      true,
    )
    assert.equal(shouldClearLoginBusyForNativeOutcome('error', false), true)
    assert.equal(
      shouldClearLoginBusyForNativeOutcome('fallback', false),
      true,
    )
  })

  it('commitSessionNavigationAfterLogin prefers e2e promote then reload', () => {
    let reloads = 0
    const promoted = commitSessionNavigationAfterLogin({
      promoteE2e: () => true,
      reload: () => {
        reloads += 1
      },
    })
    assert.equal(promoted, true)
    assert.equal(reloads, 0)

    const reloaded = commitSessionNavigationAfterLogin({
      promoteE2e: () => false,
      reload: () => {
        reloads += 1
      },
    })
    assert.equal(reloaded, true)
    assert.equal(reloads, 1)
  })
})