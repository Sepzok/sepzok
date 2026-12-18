import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  placeVoiceHoldCue,
  VOICE_HOLD_CUE_FINGER_PAD_PX,
} from './placeVoiceHoldCue.ts'

const SIZE = { width: 220, height: 72 }
const VIEW = { width: 390, height: 844 }

function boxOf(
  finger: { x: number; y: number },
  placed: { left: number; top: number },
) {
  return {
    finger,
    placed,
    right: placed.left + SIZE.width,
    bottom: placed.top + SIZE.height,
    pad: {
      left: finger.x - VOICE_HOLD_CUE_FINGER_PAD_PX,
      top: finger.y - VOICE_HOLD_CUE_FINGER_PAD_PX,
      right: finger.x + VOICE_HOLD_CUE_FINGER_PAD_PX,
      bottom: finger.y + VOICE_HOLD_CUE_FINGER_PAD_PX,
    },
  }
}

function overlapsPad(info: ReturnType<typeof boxOf>): boolean {
  return (
    info.placed.left < info.pad.right &&
    info.right > info.pad.left &&
    info.placed.top < info.pad.bottom &&
    info.bottom > info.pad.top
  )
}

describe('placeVoiceHoldCue', () => {
  it('sits above a bottom finger and misses the finger pad', () => {
    const finger = { x: 196, y: 780 }
    const placed = placeVoiceHoldCue({ finger, size: SIZE, viewport: VIEW })
    const info = boxOf(finger, placed)
    assert.ok(placed.top < finger.y - VOICE_HOLD_CUE_FINGER_PAD_PX)
    assert.equal(overlapsPad(info), false)
    assert.ok(info.bottom <= finger.y - VOICE_HOLD_CUE_FINGER_PAD_PX)
  })

  it('clamps to the viewport inset at the top and sides', () => {
    const finger = { x: 12, y: 40 }
    const placed = placeVoiceHoldCue({ finger, size: SIZE, viewport: VIEW })
    assert.ok(placed.left >= 12)
    assert.ok(placed.top >= 12)
    assert.ok(placed.left + SIZE.width <= VIEW.width - 12)
    assert.ok(placed.top + SIZE.height <= finger.y || placed.top === 12)
    assert.equal(
      overlapsPad(boxOf(finger, placed)),
      false,
    )
  })

  it('honors a larger top inset for the host safe area', () => {
    const finger = { x: 12, y: 40 }
    const placed = placeVoiceHoldCue({
      finger,
      size: SIZE,
      viewport: VIEW,
      inset: 12,
      insetTop: 47,
    })
    assert.ok(placed.top >= 47)
    assert.ok(placed.left >= 12)
  })

  it('does not place the box under the finger', () => {
    const finger = { x: 200, y: 400 }
    const placed = placeVoiceHoldCue({ finger, size: SIZE, viewport: VIEW })
    assert.ok(placed.top + SIZE.height <= finger.y)
  })
})
