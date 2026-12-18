import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import { installAndroidOssXSlot } from './capability/androidOssXSlot.ts'
import {
  hasNativeRemindBridge,
  nativeRemindCancel,
  nativeRemindList,
  nativeRemindPresent,
  nativeRemindSchedule,
} from './remindNative.ts'

describe('native remind bridge', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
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

  it('hasNativeRemindBridge is false without pluginCall', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: {},
    }
    assert.equal(hasNativeRemindBridge(), false)
  })

  it('does not call alarm-exact when the channel slot is absent', () => {
    const bridge = {
      pluginCall() {
        throw new Error('channel off must not call alarm-exact')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.throws(
      () => nativeRemindPresent({ title: '开会' }),
      /bridge role absent/,
    )
  })

  it('present throws a user-facing error when notifications are denied', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: {
        pluginCall: () =>
          JSON.stringify({
            ok: false,
            status: 403,
            body: { error: '系统未允许通知。请在系统设置中允许随造发送通知后重试。' },
          }),
      },
    }
    installAndroidOssXSlot()
    assert.throws(
      () => nativeRemindPresent({ title: '开会' }),
      /系统未允许通知/,
    )
  })

  it('present requires calling pluginCall on the bridge object', () => {
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'alarm-exact') {
          throw new Error(pluginId)
        }
        if (method === 'present') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { presented: true },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    nativeRemindPresent({ title: '开会', body: '五分钟后' })
  })

  it('schedule calls pluginCall on the bridge object', () => {
    const calls: Array<{ pluginId: string; method: string; body: string }> = []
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
        calls.push({ pluginId, method, body: bodyJson })
        if (method === 'schedule') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              id: 'r1',
              fireAt: 1_700_000_000_000,
              title: '开会',
              body: '五分钟后',
              tag: 'meet',
              mode: 'brief',
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const summary = nativeRemindSchedule({
      id: 'r1',
      appId: 'demo-remind',
      fireAt: 1_700_000_000_000,
      title: '开会',
      body: '五分钟后',
      tag: 'meet',
      vibrate: true,
      mode: 'brief',
      autoCloseMs: 6000,
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.pluginId, 'alarm-exact')
    assert.equal(calls[0]!.method, 'schedule')
    const sent = JSON.parse(calls[0]!.body) as { appId: string; mode: string }
    assert.equal(sent.appId, 'demo-remind')
    assert.equal(sent.mode, 'brief')
    assert.equal(summary.id, 'r1')
    assert.equal(summary.fireAt, 1_700_000_000_000)
  })

  it('schedule throws when exact alarm is denied', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: {
        pluginCall: () =>
          JSON.stringify({
            ok: false,
            status: 403,
            body: { error: '系统未允许精确闹钟。请在系统设置中允许随造安排精确闹钟后重试。' },
          }),
      },
    }
    installAndroidOssXSlot()
    assert.throws(
      () =>
        nativeRemindSchedule({
          id: 'r1',
          appId: 'demo-remind',
          fireAt: Date.now() + 5000,
          title: '开会',
          body: '',
          tag: 'meet',
          vibrate: true,
          mode: 'brief',
        }),
      /精确闹钟/,
    )
  })

  it('cancel and list parse native envelopes', () => {
    const bridge = {
      pluginCall(_token: string, _pluginId: string, method: string) {
        if (method === 'cancel') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { cancelled: true },
          })
        }
        if (method === 'list') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              reminders: [
                {
                  id: 'r1',
                  fireAt: 1_700_000_000_000,
                  title: '开会',
                  body: '',
                  tag: 'meet',
                  mode: 'persist',
                },
              ],
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    assert.equal(nativeRemindCancel('demo-remind', 'r1'), true)
    const rows = nativeRemindList('demo-remind')
    assert.equal(rows.length, 1)
    assert.equal(rows[0]!.mode, 'persist')
  })

  it('uses SepzokIos.remindRpc when the iOS host exposes it', () => {
    const calls: string[] = []
    const bridge = {
      remindRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        calls.push(method)
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { presented: true },
        })
      },
    }
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    assert.equal(hasNativeRemindBridge(), true)
    nativeRemindPresent({ title: '开会' })
    assert.deepEqual(calls, ['present'])
  })
})
