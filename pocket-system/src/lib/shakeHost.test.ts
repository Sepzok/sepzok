import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { SHAKE_DELTA, SHAKE_NEED } from './shakeDetect.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import { releaseAllMotion, startMotion, stopMotion } from './motionHost.ts'
import {
  handleShakeBridgeRequest,
  isShakeBridgeRequest,
  processShakeSample,
  releaseAllShake,
  startShake,
} from './shakeHost.ts'

function installAndroidBridge() {
  const calls: Array<{ method: string }> = []
  const bus = new EventTarget()
  const bridge = {
    pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
      if (this !== bridge) {
        throw new Error("Java bridge method can't be invoked on a non-injected object")
      }
      if (pluginId !== 'motion-bridge') throw new Error(pluginId)
      calls.push({ method })
      const body =
        method === 'available'
          ? {
              accelerometer: true,
              gyroscope: true,
              rotation: true,
              permission: 'granted',
            }
          : method === 'start'
            ? { ok: true, hz: 60, permission: 'granted' }
            : method === 'reading'
              ? {
                  ok: true,
                  t: Date.now(),
                  ax: 0,
                  ay: 0,
                  az: 9.8,
                }
              : { ok: true }
      return JSON.stringify({ ok: true, status: 200, body })
    },
  }
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 't',
    SepzokAndroid: bridge,
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  return calls
}

describe('sepzok.shake host', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    releaseAllShake()
    releaseAllMotion()
  })

  afterEach(() => {
    releaseAllShake()
    releaseAllMotion()
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('isShakeBridgeRequest validates shape', () => {
    assert.equal(isShakeBridgeRequest(null), false)
    assert.equal(
      isShakeBridgeRequest({
        source: 'sepzok-shake',
        type: 'request',
        id: 1,
        method: 'start',
      }),
      true,
    )
    assert.equal(
      isShakeBridgeRequest({
        source: 'sepzok-motion',
        type: 'request',
        id: 1,
        method: 'start',
      }),
      false,
    )
  })

  it('without IMU start fails unsupported, not preview', async () => {
    const started = await handleShakeBridgeRequest({
      source: 'sepzok-shake',
      type: 'request',
      id: 1,
      method: 'start',
    })
    assert.deepEqual(started, {
      ok: false,
      reason: 'unsupported',
      permission: 'unsupported',
    })
  })

  it('fires after SHAKE_NEED spikes at SHAKE_DELTA and omits raw accel', () => {
    assert.equal(
      processShakeSample({
        t: 1,
        ax: 0,
        ay: 0,
        az: 9.8,
        gx: null,
        gy: null,
        gz: null,
        alpha: null,
        beta: null,
        gamma: null,
      }),
      null,
    )
    let fired: { t: number; strength: number } | null = null
    for (let i = 0; i < SHAKE_NEED; i++) {
      const ev = processShakeSample({
        t: 20 + i * 40,
        ax: i % 2 === 0 ? SHAKE_DELTA + 4 : -(SHAKE_DELTA + 4),
        ay: 0,
        az: 9.8,
        gx: null,
        gy: null,
        gz: null,
        alpha: null,
        beta: null,
        gamma: null,
      })
      if (ev) fired = ev
    }
    assert.ok(fired)
    assert.equal(typeof fired.t, 'number')
    assert.equal(typeof fired.strength, 'number')
    assert.equal('ax' in fired, false)
    assert.ok(fired.strength >= SHAKE_DELTA)
  })

  it('keeps the IMU running when motion stops first', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls = installAndroidBridge()
    const motion = await startMotion(60, 'motion')
    const shake = await startShake()
    assert.equal(motion.ok, true)
    assert.equal(shake.ok, true)
    stopMotion('motion')
    assert.equal(calls.filter((c) => c.method === 'stop').length, 0)
    releaseAllShake()
    assert.ok(calls.some((c) => c.method === 'stop'))
  })
})
