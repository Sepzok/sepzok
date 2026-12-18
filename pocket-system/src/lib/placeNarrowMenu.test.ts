import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { placeNarrowMenu } from './placeNarrowMenu.ts'

const viewport = { left: 0, top: 0, width: 390, height: 844 }

describe('placeNarrowMenu', () => {
  it('places the panel below the trigger when there is room', () => {
    const pos = placeNarrowMenu({
      trigger: { left: 40, top: 120, right: 120, bottom: 200 },
      panel: { width: 280, height: 240 },
      viewport,
    })
    assert.equal(pos.top, 204)
    assert.equal(pos.left, 40)
  })

  it('flips above the trigger when the bottom would overflow', () => {
    const pos = placeNarrowMenu({
      trigger: { left: 40, top: 700, right: 120, bottom: 780 },
      panel: { width: 280, height: 240 },
      viewport,
    })
    assert.equal(pos.top, 456)
    assert.equal(pos.left, 40)
  })

  it('clamps horizontally so a right-edge icon stays on-screen', () => {
    const pos = placeNarrowMenu({
      trigger: { left: 320, top: 120, right: 380, bottom: 200 },
      panel: { width: 280, height: 240 },
      viewport,
    })
    assert.equal(pos.left, 102)
    assert.ok(pos.left + 280 <= viewport.width - 8)
  })

  it('prefer above keeps a short foot panel over the trigger, not the composer', () => {
    // Opener just above the composer; short panel still fits below in the viewport.
    const trigger = { left: 16, top: 680, right: 100, bottom: 720 }
    const panel = { width: 280, height: 96 }
    const auto = placeNarrowMenu({ trigger, panel, viewport, gap: 8 })
    assert.equal(auto.top, 728)
    assert.ok(auto.top >= trigger.bottom)

    const above = placeNarrowMenu({
      trigger,
      panel,
      viewport,
      gap: 8,
      prefer: 'above',
    })
    assert.equal(above.top, 576)
    assert.ok(above.top + panel.height + 8 <= trigger.top)
  })
})
