import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  addMotionSampleListener,
  getMotionCapabilities,
  getMotionReading,
  handleMotionBridgeRequest,
  hasNativeMotionBridge,
  isMotionBridgeRequest,
  releaseAllMotion,
  startMotion,
  stopMotion,
} from './motionHost.ts'

function installAndroidBridge(handlers: {
  available?: Record<string, unknown>
  start?: Record<string, unknown>
  reading?: Record<string, unknown>
  requestPermission?: Record<string, unknown>
}) {
  const calls: Array<{ method: string; body: string }> = []
  const bus = new EventTarget()
  const bridge = {
    pluginCall(this: unknown, _token: string, pluginId: string, method: string, bodyJson: string) {
      if (this !== bridge) {
        throw new Error("Java bridge method can't be invoked on a non-injected object")
      }
      if (pluginId !== 'motion-bridge') throw new Error(pluginId)
      calls.push({ method, body: bodyJson })
      const body =
        method === 'available'
          ? handlers.available ?? {
              accelerometer: true,
              gyroscope: true,
              rotation: true,
              permission: 'granted',
            }
          : method === 'start'
            ? handlers.start ?? { ok: true, hz: 60, permission: 'granted' }
            : method === 'reading'
              ? handlers.reading ?? {
                  ok: true,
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
                }
              : method === 'requestPermission'
                ? handlers.requestPermission ?? { permission: 'granted', status: 'granted' }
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

describe('sepzok.motion host bridge', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    releaseAllMotion()
  })

  afterEach(() => {
    releaseAllMotion()
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('isMotionBridgeRequest validates shape', () => {
    assert.equal(isMotionBridgeRequest(null), false)
    assert.equal(
      isMotionBridgeRequest({
        source: 'sepzok-motion',
        type: 'request',
        id: 1,
        method: 'start',
      }),
      true,
    )
    assert.equal(
      isMotionBridgeRequest({
        source: 'sepzok-activity',
        type: 'request',
        id: 1,
        method: 'start',
      }),
      false,
    )
  })

  it('without IMU reports unsupported, not preview, and does not fake 9.8', async () => {
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { DeviceMotionEvent?: unknown }).DeviceMotionEvent
    const caps = getMotionCapabilities()
    assert.equal(caps.accelerometer, false)
    assert.equal(caps.permission, 'unsupported')
    const started = await handleMotionBridgeRequest({
      source: 'sepzok-motion',
      type: 'request',
      id: 1,
      method: 'start',
      params: { hz: 60 },
    })
    assert.deepEqual(started, {
      ok: false,
      reason: 'unsupported',
      permission: 'unsupported',
    })
    const reading = await handleMotionBridgeRequest({
      source: 'sepzok-motion',
      type: 'request',
      id: 2,
      method: 'getReading',
    })
    assert.equal((reading as { ok: boolean }).ok, false)
    assert.equal((reading as { reason: string }).reason, 'unsupported')
    assert.notEqual((reading as { az?: number }).az, 9.8)
  })

  it('web DeviceMotionEvent start maps accelerationIncludingGravity', async () => {
    const listeners = new Set<(ev: unknown) => void>()
    ;(globalThis as { DeviceMotionEvent?: unknown }).DeviceMotionEvent = class {}
    ;(globalThis as { window?: unknown }).window = {
      addEventListener(type: string, fn: (ev: unknown) => void) {
        if (type === 'devicemotion') listeners.add(fn)
      },
      removeEventListener(type: string, fn: (ev: unknown) => void) {
        if (type === 'devicemotion') listeners.delete(fn)
      },
    }
    const started = await startMotion(30)
    assert.equal(started.ok, true)
    assert.equal(started.hz, 30)
    assert.equal(getMotionCapabilities().accelerometer, true)
    const idle = getMotionReading()
    assert.equal(idle.ok, false)
    assert.equal(idle.reason, 'idle')
    for (const fn of listeners) {
      fn({
        accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 },
      })
    }
    const reading = getMotionReading()
    assert.equal(reading.ok, true)
    assert.equal(reading.az, 9.8)
    assert.equal(reading.ax, 0)
    stopMotion()
    delete (globalThis as { DeviceMotionEvent?: unknown }).DeviceMotionEvent
  })

  it('unknown method fails honestly', async () => {
    const result = await handleMotionBridgeRequest({
      source: 'sepzok-motion',
      type: 'request',
      id: 3,
      method: 'explode' as 'start',
    })
    assert.equal((result as { ok: boolean }).ok, false)
    assert.match(String((result as { reason: string }).reason), /unknown/)
  })

  it('getReading before start is idle', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    installAndroidBridge({})
    assert.equal(hasNativeMotionBridge(), true)
    const idle = getMotionReading()
    assert.equal(idle.ok, false)
    assert.equal(idle.reason, 'idle')
  })

  it('native start clamps hz 120 to 60 and member-calls motionRpc', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls = installAndroidBridge({})
    const started = await startMotion(120)
    assert.equal(started.ok, true)
    assert.equal(started.hz, 60)
    const startCall = calls.find((c) => c.method === 'start')
    assert.ok(startCall)
    assert.equal(JSON.parse(startCall.body).hz, 60)
    const reading = await handleMotionBridgeRequest({
      source: 'sepzok-motion',
      type: 'request',
      id: 4,
      method: 'getReading',
    })
    assert.equal((reading as { ok: boolean }).ok, true)
    assert.equal((reading as { az: number }).az, 9.8)
    stopMotion()
  })

  it('subscribe pump emits one latest sample without a history array', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    installAndroidBridge({})
    const seen: unknown[] = []
    const stopListen = addMotionSampleListener((sample) => {
      seen.push(sample)
    })
    await startMotion(60)
    await new Promise((resolve) => setTimeout(resolve, 30))
    stopListen()
    stopMotion()
    assert.ok(seen.length >= 1)
    const first = seen[0] as { samples?: unknown; az?: number; ok?: boolean; ax?: number }
    assert.equal(Array.isArray(first.samples), false)
    assert.equal(first.ok, true)
    assert.equal(first.az, 9.8)
    assert.equal(typeof first.ax, 'number')
  })

  it('requestPermission does not call activity permission', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls = installAndroidBridge({
      requestPermission: { permission: 'granted', status: 'granted' },
    })
    const perm = await handleMotionBridgeRequest({
      source: 'sepzok-motion',
      type: 'request',
      id: 5,
      method: 'requestPermission',
    })
    assert.equal(perm, 'granted')
    assert.equal(calls.every((c) => c.method !== 'activity'), true)
  })
})
