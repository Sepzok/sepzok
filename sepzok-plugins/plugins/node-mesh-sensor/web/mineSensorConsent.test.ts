import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  bindMineSensorConsent,
  completeMineSensorConsent,
  requestMineSensorConsent,
  setSensorCaptureTimeoutForTests,
} from './mineSensorConsent.ts'

afterEach(() => {
  bindMineSensorConsent(null)
  completeMineSensorConsent(false)
  setSensorCaptureTimeoutForTests(null)
})

describe('sensor capture consent', () => {
  it('returns false when nobody is on the capture page', async () => {
    const allowed = await requestMineSensorConsent({
      slot: 'device.camera',
      sessionId: 'hs_none',
    })
    assert.equal(allowed.allowed, false)
  })

  it('returns false when the gesture times out', async () => {
    setSensorCaptureTimeoutForTests(30)
    bindMineSensorConsent(() => {})
    const allowed = await requestMineSensorConsent({
      slot: 'speech.mic',
      sessionId: 'hs_timeout',
    })
    assert.equal(allowed.allowed, false)
  })

  it('returns false on deny and true only after an explicit complete', async () => {
    bindMineSensorConsent(() => {})
    const denied = requestMineSensorConsent({
      slot: 'device.camera',
      sessionId: 'hs_deny',
    })
    completeMineSensorConsent(false)
    assert.equal((await denied).allowed, false)

    let saw = false
    bindMineSensorConsent(() => {
      saw = true
    })
    const allowed = requestMineSensorConsent({
      slot: 'device.camera',
      sessionId: 'hs_ok',
      requesterName: '书房电脑',
      purpose: '拍照',
    })
    assert.equal(saw, true)
    completeMineSensorConsent(true)
    assert.equal((await allowed).allowed, true)
  })
})
