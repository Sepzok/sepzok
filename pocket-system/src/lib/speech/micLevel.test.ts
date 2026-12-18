import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  micMeterPct,
  micMeterThresholdPct,
  rmsFloat,
  rmsS16le,
} from './micLevel.ts'

describe('micLevel', () => {
  it('computes RMS from float and s16le tails', () => {
    assert.equal(rmsFloat([]), 0)
    assert.ok(Math.abs(rmsFloat([0.5, -0.5, 0.5, -0.5]) - 0.5) < 1e-6)
    const pcm = new Uint8Array(8)
    // two samples: 16384 and -16384
    pcm[0] = 0
    pcm[1] = 0x40
    pcm[2] = 0
    pcm[3] = 0xc0
    pcm[4] = 0
    pcm[5] = 0x40
    pcm[6] = 0
    pcm[7] = 0xc0
    assert.ok(Math.abs(rmsS16le(pcm) - 0.5) < 0.01)
    assert.ok(rmsS16le(pcm, 1) > 0)
  })

  it('maps quiet speech onto a visible meter and keeps the gate tick on-scale', () => {
    assert.equal(micMeterPct(0), 0)
    assert.ok(micMeterPct(0.004) > 20)
    assert.ok(micMeterPct(0.004) < 70)
    assert.ok(micMeterPct(0.04) > micMeterPct(0.004))
    const tick = micMeterThresholdPct(50)
    assert.ok(tick > 15 && tick < 70)
    assert.ok(micMeterThresholdPct(100) > tick)
    assert.ok(micMeterThresholdPct(0) < tick)
  })
})
