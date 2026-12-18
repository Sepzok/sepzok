import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  resolveAppLauncherGesture,
  shouldSwallowTapAfterPress,
} from './appLauncherGesture.ts'

describe('app launcher gesture contract', () => {
  it('tap opens, long-press opens menu; select mode toggles on tap only', () => {
    assert.equal(
      resolveAppLauncherGesture({ kind: 'tap', selectMode: false }),
      'open',
    )
    assert.equal(
      resolveAppLauncherGesture({ kind: 'long-press', selectMode: false }),
      'menu',
    )
    assert.equal(
      resolveAppLauncherGesture({ kind: 'tap', selectMode: true }),
      'toggle',
    )
    assert.equal(
      resolveAppLauncherGesture({ kind: 'long-press', selectMode: true }),
      'ignore',
    )
  })

  it('swallows click after long-press or cancelled press', () => {
    assert.equal(shouldSwallowTapAfterPress({ fired: true, cancelled: false }), true)
    assert.equal(shouldSwallowTapAfterPress({ fired: false, cancelled: true }), true)
    assert.equal(shouldSwallowTapAfterPress({ fired: false, cancelled: false }), false)
  })
})