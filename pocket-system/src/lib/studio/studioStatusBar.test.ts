import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  resolveStudioStatusBarAction,
  shouldApplyStudioAppStatusBar,
} from './studioStatusBar.ts'

describe('shouldApplyStudioAppStatusBar', () => {
  it('applies only on fullscreen preview', () => {
    assert.equal(
      shouldApplyStudioAppStatusBar({
        applyAppChrome: true,
        sessionActive: true,
        previewStack: 'fullscreen',
      }),
      true,
    )
  })

  it('does not apply on create sheet / workbench / framed', () => {
    for (const previewStack of ['off', 'im', 'framed'] as const) {
      assert.equal(
        shouldApplyStudioAppStatusBar({
          applyAppChrome: true,
          sessionActive: true,
          previewStack,
        }),
        false,
        previewStack,
      )
    }
  })

  it('does not apply when chrome or session is off', () => {
    assert.equal(
      shouldApplyStudioAppStatusBar({
        applyAppChrome: false,
        sessionActive: true,
        previewStack: 'fullscreen',
      }),
      false,
    )
    assert.equal(
      shouldApplyStudioAppStatusBar({
        applyAppChrome: true,
        sessionActive: false,
        previewStack: 'fullscreen',
      }),
      false,
    )
  })

  it('restores host only for the visible workbench', () => {
    assert.equal(
      resolveStudioStatusBarAction({
        applyAppChrome: true,
        sessionActive: true,
        previewStack: 'off',
      }),
      'restoreHost',
    )
    assert.equal(
      resolveStudioStatusBarAction({
        applyAppChrome: true,
        sessionActive: true,
        previewStack: 'fullscreen',
      }),
      'apply',
    )
    assert.equal(
      resolveStudioStatusBarAction({
        applyAppChrome: true,
        sessionActive: false,
        previewStack: 'off',
      }),
      'idle',
    )
    assert.equal(
      resolveStudioStatusBarAction({
        applyAppChrome: true,
        sessionActive: false,
        previewStack: 'fullscreen',
      }),
      'idle',
    )
  })
})
