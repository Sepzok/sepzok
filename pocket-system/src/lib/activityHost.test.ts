import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import { installAndroidOssXSlot } from './capability/androidOssXSlot.ts'
import {
  getActivityCapabilities,
  handleActivityBridgeRequest,
  hasNativeActivityBridge,
  isActivityBridgeRequest,
} from './activityHost.ts'

describe('pocket.activity host bridge', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('isActivityBridgeRequest validates shape', () => {
    assert.equal(isActivityBridgeRequest(null), false)
    assert.equal(
      isActivityBridgeRequest({
        source: 'sepzok-activity',
        type: 'request',
        id: 1,
        method: 'getSteps',
      }),
      true,
    )
    assert.equal(
      isActivityBridgeRequest({
        source: 'sepzok-device',
        type: 'request',
        id: 1,
        method: 'getSteps',
      }),
      false,
    )
  })

  it('preview getCapabilities reports unsupported without activityRpc', () => {
    const caps = getActivityCapabilities()
    assert.equal(caps.steps, false)
    assert.equal(caps.permission, 'unsupported')
  })

  it('without pedometer getSteps returns unsupported, not a fake count', async () => {
    const result = await handleActivityBridgeRequest({
      source: 'sepzok-activity',
      type: 'request',
      id: 1,
      method: 'getSteps',
      params: { range: 'today' },
    })
    assert.deepEqual(result, { ok: false, reason: 'unsupported' })
  })

  it('native getSteps calls activityRpc on the bridge object', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: Array<{ method: string; body: string }> = []
    const bus = new EventTarget()
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId === 'host-permissions') {
          if (method === 'status') {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: { group: 'activity', status: 'granted' },
            })
          }
          return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
        }
        if (pluginId !== 'step-counter') throw new Error(pluginId)
        calls.push({ method, body: bodyJson })
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { steps: true, source: 'pedometer' },
          })
        }
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            ok: true,
            steps: 1234,
            range: 'today',
            sinceMs: 1_724_400_000_000,
            untilMs: 1_724_450_000_000,
            source: 'pedometer',
            completeDay: false,
          },
        })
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
    installAndroidOssXSlot()
    assert.equal(hasNativeActivityBridge(), true)
    const caps = getActivityCapabilities()
    assert.equal(caps.steps, true)
    assert.equal(caps.permission, 'granted')
    const result = await handleActivityBridgeRequest({
      source: 'sepzok-activity',
      type: 'request',
      id: 2,
      method: 'getSteps',
      params: { range: 'today' },
    })
    assert.equal((result as { ok: boolean }).ok, true)
    assert.equal((result as { steps: number }).steps, 1234)
    assert.equal((result as { source: string }).source, 'pedometer')
    assert.equal(calls.some((c) => c.method === 'getSteps'), true)
    const sent = JSON.parse(calls.find((c) => c.method === 'getSteps')!.body) as {
      range: string
    }
    assert.equal(sent.range, 'today')
  })

  it('does not read steps when the channel slot is absent', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    let called = false
    const bridge = {
      pluginCall(_token: string, pluginId: string) {
        if (pluginId === 'step-counter') called = true
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { steps: true, source: 'pedometer' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(getActivityCapabilities().steps, false)
    assert.equal(called, false)
  })

  it('native getSteps without a numeric steps field is not zero', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bus = new EventTarget()
    const bridge = {
      pluginCall(_token: string, pluginId: string) {
        if (pluginId === 'host-permissions') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { group: 'activity', status: 'granted' },
          })
        }
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { ok: true, source: 'pedometer' },
        })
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
    installAndroidOssXSlot()
    const result = await handleActivityBridgeRequest({
      source: 'sepzok-activity',
      type: 'request',
      id: 3,
      method: 'getSteps',
      params: { range: 'today' },
    })
    assert.deepEqual(result, { ok: false, reason: 'unsupported', permission: 'granted' })
  })
})
