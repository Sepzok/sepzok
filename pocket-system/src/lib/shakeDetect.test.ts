import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  emptyShakeAccel,
  noteShakeSample,
  SHAKE_COOLDOWN_MS,
  SHAKE_DELTA,
  SHAKE_NEED,
  SHAKE_WINDOW_MS,
} from './shakeDetect.ts'

function spike(
  acc: ReturnType<typeof emptyShakeAccel>,
  now: number,
  bump = SHAKE_DELTA + 4,
) {
  return noteShakeSample(acc, now, {
    x: acc.haveLast ? acc.lastX + bump : bump,
    y: acc.haveLast ? acc.lastY + bump : 0,
    z: acc.haveLast ? acc.lastZ : 0,
  })
}

describe('shake detection', () => {
  it('needs several spikes inside the window and then cools down', () => {
    let acc = emptyShakeAccel()
    const first = spike(acc, 1000)
    acc = first.next
    assert.equal(first.fire, false)
    let last = first
    for (let i = 0; i < SHAKE_NEED; i += 1) {
      last = spike(acc, 1100 + i * 80)
      acc = last.next
    }
    assert.equal(last.fire, true)
    const cooled = spike(acc, last.next.lastFire + SHAKE_COOLDOWN_MS - 20)
    assert.equal(cooled.fire, false)
    let lateAcc = { ...cooled.next, spikes: [] as number[] }
    const lateStart = last.next.lastFire + SHAKE_COOLDOWN_MS + 40
    let late = cooled
    for (let i = 0; i < SHAKE_NEED; i += 1) {
      late = spike(lateAcc, lateStart + i * 80)
      lateAcc = late.next
    }
    assert.equal(late.fire, true)
  })

  it('drops spikes that fall outside the window', () => {
    let acc = emptyShakeAccel()
    let noted = spike(acc, 500)
    acc = noted.next
    noted = spike(acc, 500 + SHAKE_WINDOW_MS + 20)
    acc = noted.next
    noted = spike(acc, 500 + SHAKE_WINDOW_MS + 100)
    assert.equal(noted.fire, false)
    assert.ok(noted.next.spikes.length < SHAKE_NEED)
  })

  it('ignores tiny jostle and bad samples', () => {
    const primed = noteShakeSample(emptyShakeAccel(), 10, { x: 0, y: 0, z: 9.8 })
    const quiet = noteShakeSample(primed.next, 30, { x: 0.2, y: -0.1, z: 9.7 })
    assert.equal(quiet.fire, false)
    assert.deepEqual(quiet.next.spikes, [])
    const bad = noteShakeSample(primed.next, Number.NaN, { x: 40, y: 40, z: 40 })
    assert.equal(bad.fire, false)
  })
})
