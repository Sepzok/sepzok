import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

describe('motion native guards', () => {
  it('Android IMU is not store-blocked and does not use magnetometer or high-rate permission', () => {
    const core = readFileSync(
      'plugins/motion-bridge/android/src/main/kotlin/app/sepzok/runtime/device/MotionCore.kt',
      'utf8',
    )
    const manifest = readFileSync(
      'apps/mobile-shell/android/app/src/main/AndroidManifest.xml',
      'utf8',
    )
    assert.doesNotMatch(core, /PLAY_STORE/)
    assert.doesNotMatch(core, /ACTIVITY_RECOGNITION/)
    assert.doesNotMatch(core, /(?<!GAME_)TYPE_ROTATION_VECTOR/)
    assert.match(core, /TYPE_GAME_ROTATION_VECTOR/)
    assert.match(core, /TYPE_ACCELEROMETER/)
    assert.doesNotMatch(manifest, /HIGH_SAMPLING_RATE_SENSORS/)
  })

  it('iOS IMU does not reuse pedometer authorization', () => {
    const core = readFileSync(
      'apps/ios-shell/Sepzok/Host/MotionCore.swift',
      'utf8',
    )
    assert.doesNotMatch(core, /CMPedometer/)
    assert.match(core, /iosGravityToAndroidAccel/)
    assert.match(core, /xArbitraryZVertical/)
  })
})
