import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assignDesktopRunSurfaceTiers,
  DESKTOP_LIVE_SOFT_CAP,
  desktopRunTierRowsFromSlots,
} from './desktopSurfaceTiers.ts'
import type { DesktopSlot } from './desktopSlots.ts'

describe('assignDesktopRunSurfaceTiers', () => {
  it('marks focused run hot and fills warm up to soft cap', () => {
    const rows = [
      { slotId: 'a', appId: 'app-a', lastFocusedAt: 10 },
      { slotId: 'b', appId: 'app-b', lastFocusedAt: 30 },
      { slotId: 'c', appId: 'app-c', lastFocusedAt: 20 },
      { slotId: 'd', appId: 'app-d', lastFocusedAt: 5 },
    ]
    const tiers = assignDesktopRunSurfaceTiers(rows, 'a', 3)
    assert.equal(tiers.get('a'), 'hot')
    assert.equal(tiers.get('b'), 'warm')
    assert.equal(tiers.get('c'), 'warm')
    assert.equal(tiers.get('d'), 'cold')
  })

  it('keeps only hot when soft cap is 1', () => {
    const rows = [
      { slotId: 'a', appId: 'app-a', lastFocusedAt: 1 },
      { slotId: 'b', appId: 'app-b', lastFocusedAt: 2 },
    ]
    const tiers = assignDesktopRunSurfaceTiers(rows, 'a', 1)
    assert.equal(tiers.get('a'), 'hot')
    assert.equal(tiers.get('b'), 'cold')
  })

  it('defaults soft cap constant is 3', () => {
    assert.equal(DESKTOP_LIVE_SOFT_CAP, 3)
  })
})

describe('desktopRunTierRowsFromSlots', () => {
  it('keeps only run slots', () => {
    const slots: DesktopSlot[] = [
      {
        id: 'h',
        view: { kind: 'home' },
        pinned: true,
        lastFocusedAt: 1,
      },
      {
        id: 'r',
        view: { kind: 'run', appId: 'x' },
        pinned: false,
        lastFocusedAt: 2,
      },
    ]
    const rows = desktopRunTierRowsFromSlots(slots)
    assert.deepEqual(rows, [
      { slotId: 'r', appId: 'x', lastFocusedAt: 2 },
    ])
  })
})
