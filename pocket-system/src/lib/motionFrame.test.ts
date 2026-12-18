import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  STANDARD_G,
  clampMotionHz,
  iosGravityToAndroidAccel,
  sampleFromDeviceMotionEvent,
  sampleHasHistoryArray,
  screenSteerFromDeviceAccel,
  steerFromMotionReading,
} from './motionFrame.ts'

describe('motionFrame', () => {
  it('clamps hz to 15, 30, or 60', () => {
    assert.equal(clampMotionHz(undefined), 60)
    assert.equal(clampMotionHz(10), 15)
    assert.equal(clampMotionHz(15), 15)
    assert.equal(clampMotionHz(20), 30)
    assert.equal(clampMotionHz(30), 30)
    assert.equal(clampMotionHz(60), 60)
    assert.equal(clampMotionHz(120), 60)
  })

  it('maps iOS face-up gravity to Android +Z g', () => {
    const sample = iosGravityToAndroidAccel(0, 0, -1)
    assert.ok(Math.abs(sample.az - STANDARD_G) < 1e-6)
    assert.equal(sample.ax, 0)
    assert.equal(sample.ay, 0)
  })

  it('maps DeviceMotionEvent gravity accel and ignores empty events', () => {
    const sample = sampleFromDeviceMotionEvent(
      { accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 } },
      12,
    )
    assert.deepEqual(sample, {
      t: 12,
      ax: 0,
      ay: 0,
      az: 9.8,
      gx: null,
      gy: null,
      gz: null,
      alpha: null,
      beta: null,
      gamma: null,
    })
    assert.equal(sampleFromDeviceMotionEvent({}), null)
    assert.equal(
      sampleFromDeviceMotionEvent({
        accelerationIncludingGravity: { x: null, y: null, z: null },
      }),
      null,
    )
  })

  it('rejects a history array on the sample object', () => {
    assert.equal(sampleHasHistoryArray({ t: 1, samples: [] }), true)
    assert.equal(sampleHasHistoryArray({ t: 1, ax: 0 }), false)
  })

  it('portrait left-side-down steers left (negate ax)', () => {
    const leftDown = screenSteerFromDeviceAccel(STANDARD_G, 0, 0)
    const oldWrong = STANDARD_G / STANDARD_G
    assert.ok(leftDown < -0.99)
    assert.ok(oldWrong > 0)
    assert.notEqual(Math.sign(leftDown), Math.sign(oldWrong))
    assert.ok(screenSteerFromDeviceAccel(-STANDARD_G, 0, 0) > 0.99)
  })

  it('landscape 90 uses ay; 270 and -90 use -ay', () => {
    assert.ok(screenSteerFromDeviceAccel(0, STANDARD_G, 90) > 0.99)
    assert.ok(screenSteerFromDeviceAccel(0, STANDARD_G, 270) < -0.99)
    assert.ok(screenSteerFromDeviceAccel(0, STANDARD_G, -90) < -0.99)
    assert.ok(screenSteerFromDeviceAccel(0, -STANDARD_G, 90) < -0.99)
  })

  it('steerFromMotionReading accepts subscribe samples without ok', () => {
    const portrait = steerFromMotionReading({ ax: 4.9, ay: 0 }, 0)
    assert.ok(portrait < 0)
    assert.notEqual(portrait, 0)
    const landscape = steerFromMotionReading({ ax: 0, ay: 4.9 }, 90)
    assert.ok(landscape > 0)
    assert.notEqual(landscape, 0)
    assert.equal(steerFromMotionReading({ ok: false, ax: 4.9 }, 0), 0)
    assert.ok(steerFromMotionReading({ ok: true, ax: 4.9 }, 0) < 0)
  })
})
