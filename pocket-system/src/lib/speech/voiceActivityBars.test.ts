import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { speechRmsForCeilingLevel, speechRmsForPresenceLevel } from './pcmDenoise.ts'
import {
  pushVoiceLevelHistory,
  VOICE_ACTIVITY_BAR_COUNT,
  VOICE_ACTIVITY_HOLD_MS,
  VOICE_ACTIVITY_OFF_RATIO,
  voiceActivityVisible,
  voiceLevelBarHeights,
} from './voiceActivityBars.ts'

const floor = speechRmsForPresenceLevel(50)
const ceil = speechRmsForCeilingLevel(88)

describe('voiceActivityBars', () => {
  it('keeps a fixed-length RMS history', () => {
    let hist: number[] = []
    for (let i = 1; i <= VOICE_ACTIVITY_BAR_COUNT + 3; i++) {
      hist = pushVoiceLevelHistory(hist, i / 100)
    }
    assert.equal(hist.length, VOICE_ACTIVITY_BAR_COUNT)
    assert.equal(hist[0], (4) / 100)
    assert.equal(hist[hist.length - 1], (VOICE_ACTIVITY_BAR_COUNT + 3) / 100)
  })

  it('hides below the floor and stays on through a short dip', () => {
    const quiet = voiceActivityVisible({
      active: true,
      rms: floor * 0.4,
      floorRms: floor,
      wasVisible: false,
      lastOnAt: 0,
      now: 1_000,
    })
    assert.equal(quiet.visible, false)

    const speaking = voiceActivityVisible({
      active: true,
      rms: floor * 1.2,
      floorRms: floor,
      wasVisible: false,
      lastOnAt: 0,
      now: 1_000,
    })
    assert.equal(speaking.visible, true)

    const dip = voiceActivityVisible({
      active: true,
      rms: floor * VOICE_ACTIVITY_OFF_RATIO + 1e-6,
      floorRms: floor,
      wasVisible: true,
      lastOnAt: 1_000,
      now: 1_000 + VOICE_ACTIVITY_HOLD_MS - 10,
    })
    assert.equal(dip.visible, true)

    const expired = voiceActivityVisible({
      active: true,
      rms: floor * VOICE_ACTIVITY_OFF_RATIO + 1e-6,
      floorRms: floor,
      wasVisible: true,
      lastOnAt: 1_000,
      now: 1_000 + VOICE_ACTIVITY_HOLD_MS + 10,
    })
    assert.equal(expired.visible, false)

    const inactive = voiceActivityVisible({
      active: false,
      rms: floor * 2,
      floorRms: floor,
      wasVisible: true,
      lastOnAt: 1_000,
      now: 1_010,
    })
    assert.equal(inactive.visible, false)
  })

  it('maps quiet-in-band and loud histories to rising heights; over-ceil is hot', () => {
    const quietHist = [floor * 0.2, floor * 0.3, floor * 0.1]
    const quiet = voiceLevelBarHeights(quietHist, floor, ceil, 3)
    assert.deepEqual(quiet.heights, [0, 0, 0])
    assert.equal(quiet.hot, false)

    const mid = floor * 4
    const loud = mid * 3
    const band = voiceLevelBarHeights([mid, loud], floor, ceil, 2)
    assert.ok(band.heights[0]! > 0)
    assert.ok(band.heights[1]! > band.heights[0]!)
    assert.equal(band.hot, false)

    const hot = voiceLevelBarHeights([ceil * 1.4], floor, ceil, 1)
    assert.equal(hot.hot, true)
    assert.ok(hot.heights[0]! > 0)
  })
})
