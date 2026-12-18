import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { clampStatusHudPos, STATUS_HUD_MARGIN } from './studioHudPos.ts'

describe('clampStatusHudPos', () => {
  it('keeps the panel left of a right rail reserve', () => {
    const clamped = clampStatusHudPos(
      { left: 400, top: 12 },
      200,
      80,
      360,
      640,
      { rightReserve: 72 },
    )
    assert.equal(
      clamped.left,
      360 - 200 - STATUS_HUD_MARGIN - 72,
    )
    assert.equal(clamped.top, STATUS_HUD_MARGIN)
  })
})
