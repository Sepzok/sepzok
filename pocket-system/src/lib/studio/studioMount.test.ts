import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  resolveStudioHostParkMode,
  shouldMountStudioSession,
} from './studioMount.ts'
import type { StudioLiveSnapshot } from './session.ts'

function snap(
  overrides: Partial<StudioLiveSnapshot> = {},
): StudioLiveSnapshot {
  return {
    appId: 'a',
    appName: 'a',
    busy: false,
    awaitingUser: false,
    pendingContinue: false,
    hudPhase: null,
    softProgress: 0,
    speech: null,
    speechAsk: null,
    bubbleOpen: false,
    speechMuted: false,
    ...overrides,
  }
}

describe('studio mount visibility', () => {
  it('keeps live parked sessions off-screen for agent preview', () => {
    assert.equal(
      resolveStudioHostParkMode({
        isForeground: false,
        snapshot: snap({ busy: true }),
      }),
      'offscreen',
    )
    assert.equal(
      resolveStudioHostParkMode({
        isForeground: false,
        snapshot: snap(),
      }),
      'none',
    )
    assert.equal(
      resolveStudioHostParkMode({
        isForeground: true,
        snapshot: snap({ busy: true }),
      }),
      'foreground',
    )
  })

  it('keeps listed sessions mounted across the view-change park gap', () => {
    assert.equal(
      shouldMountStudioSession({ parked: true, isForeground: false }),
      true,
    )
    assert.equal(
      shouldMountStudioSession({ parked: false, isForeground: true }),
      true,
    )
    assert.equal(
      shouldMountStudioSession({ parked: false, isForeground: false }),
      true,
    )
  })
})
