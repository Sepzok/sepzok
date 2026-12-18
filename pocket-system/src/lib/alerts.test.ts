import assert from 'node:assert/strict'
import { describe, it, beforeEach, afterEach } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  __resetAlertTimersForTests,
  bindCallAlertHost,
  getAlertCapabilities,
  handleAlertBridgeRequest,
  isAlertBridgeRequest,
  presentAlert,
  requestAlertPermission,
  scheduleAlert,
  subscribeAlertActions,
  type ActiveCallAlert,
  type AlertActionResult,
} from './alerts.ts'

describe('pocket.alert core', () => {
  let unbind: (() => void) | null = null
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    __resetAlertTimersForTests()
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  afterEach(() => {
    unbind?.()
    unbind = null
    __resetAlertTimersForTests()
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('isAlertBridgeRequest validates shape', () => {
    assert.equal(isAlertBridgeRequest(null), false)
    assert.equal(
      isAlertBridgeRequest({
        source: 'sepzap-alert',
        type: 'request',
        id: 1,
        method: 'present',
      }),
      true,
    )
    assert.equal(
      isAlertBridgeRequest({
        source: 'sepzap-remind',
        type: 'request',
        id: 1,
        method: 'present',
      }),
      false,
    )
  })

  it('present resolves with host action and emits onAction', async () => {
    const seen: Array<AlertActionResult & { appId: string; tag: string }> = []
    const unsub = subscribeAlertActions((d) => seen.push(d))
    unbind = bindCallAlertHost(async (alert: ActiveCallAlert) => {
      assert.equal(alert.title, '回来')
      assert.equal(alert.appId, 'app-1')
      return {
        id: alert.id,
        action: 'accept',
        vibratePlayed: true,
        soundPlayed: false,
      }
    }, () => {})

    const result = await presentAlert('app-1', {
      title: '回来',
      body: '继续工作',
      tag: 't1',
      vibrate: false,
      sound: false,
    })
    assert.equal(result.action, 'accept')
    assert.equal(result.vibratePlayed, true)
    assert.equal(seen.length, 1)
    assert.equal(seen[0]?.action, 'accept')
    assert.equal(seen[0]?.appId, 'app-1')
    unsub()
  })

  it('present without host returns dismiss with no effects', async () => {
    const result = await presentAlert('app-1', { title: 'x' })
    assert.equal(result.action, 'dismiss')
    assert.equal(result.vibratePlayed, false)
    assert.equal(result.soundPlayed, false)
  })

  it('bridge present/schedule validate title', async () => {
    await assert.rejects(
      () =>
        handleAlertBridgeRequest('app-1', {
          source: 'sepzap-alert',
          type: 'request',
          id: 1,
          method: 'present',
          params: { title: '  ' },
        }),
      /标题/,
    )
    await assert.rejects(
      () =>
        scheduleAlert('app-1', { title: 'ok' }),
      /at|in/,
    )
  })

  it('bridge present returns host result', async () => {
    unbind = bindCallAlertHost(async (alert) => ({
      id: alert.id,
      action: 'dismiss',
      vibratePlayed: false,
      soundPlayed: true,
    }), () => {})

    const result = await handleAlertBridgeRequest('app-x', {
      source: 'sepzap-alert',
      type: 'request',
      id: 9,
      method: 'present',
      params: { title: 'Hello', body: 'World' },
    })
    assert.ok(result && typeof result === 'object')
    const r = result as AlertActionResult
    assert.equal(r.action, 'dismiss')
    assert.equal(r.soundPlayed, true)
  })

  it('accept opens source app via bound openApp', async () => {
    const opened: string[] = []
    unbind = bindCallAlertHost(
      async (alert) => ({
        id: alert.id,
        action: 'accept',
        vibratePlayed: false,
        soundPlayed: false,
      }),
      (appId) => {
        opened.push(appId)
      },
    )
    await presentAlert('biz-9', { title: 'Call' })
    assert.deepEqual(opened, ['biz-9'])
  })

  it('getCapabilities returns web defaults without native bridge', async () => {
    const cap = await getAlertCapabilities()
    assert.equal(cap.present, true)
    assert.equal(cap.scheduleNative, false)
    assert.equal(cap.backgroundReliable, false)
  })

  it('bridge getCapabilities returns capability shape', async () => {
    const cap = await handleAlertBridgeRequest('app-1', {
      source: 'sepzap-alert',
      type: 'request',
      id: 11,
      method: 'getCapabilities',
    })
    assert.ok(cap && typeof cap === 'object')
    const c = cap as { present: boolean; backgroundReliable: boolean }
    assert.equal(c.present, true)
    assert.equal(c.backgroundReliable, false)
  })

  it('bridge requestPermission resolves on web', async () => {
    const result = await handleAlertBridgeRequest('app-1', {
      source: 'sepzap-alert',
      type: 'request',
      id: 12,
      method: 'requestPermission',
    })
    assert.ok(result && typeof result === 'object')
    const r = result as { notifications: string; canScheduleExact: boolean }
    assert.ok(['granted', 'denied', 'default', 'unsupported'].includes(r.notifications))
    assert.equal(r.canScheduleExact, false)
  })

  it('native getCapabilities parses Android available RPC', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'test-token',
      SepzokAndroid: {
        pluginCall: (_token: string, pluginId: string, method: string) => {
          if (pluginId !== 'alert-fullscreen') {
            return JSON.stringify({ ok: false, status: 400, body: { error: pluginId } })
          }
          if (method === 'available') {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: {
                present: true,
                scheduleNative: true,
                canScheduleExact: true,
                notificationsEnabled: true,
                canUseFullScreenIntent: true,
                backgroundReliable: true,
                needsSettings: [],
              },
            })
          }
          return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
        },
      },
    }
    try {
      const cap = await getAlertCapabilities()
      assert.equal(cap.scheduleNative, true)
      assert.equal(cap.backgroundReliable, true)
    } finally {
      delete (globalThis as { window?: unknown }).window
    }
  })

  it('requestAlertPermission waits for pocket-alert-permission event', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'test-token',
      addEventListener: (
        type: string,
        fn: (ev: Event) => void,
      ) => {
        if (type === 'sepzap-alert-permission') {
          queueMicrotask(() => {
            fn(
              new CustomEvent('sepzap-alert-permission', {
                detail: {
                  notifications: 'granted',
                  canScheduleExact: true,
                  canUseFullScreenIntent: false,
                  needsSettings: ['full_screen_intent'],
                },
              }),
            )
          })
        }
      },
      removeEventListener: () => {},
      SepzokAndroid: {
        pluginCall: (_token: string, pluginId: string, method: string) => {
          if (pluginId !== 'alert-fullscreen') {
            return JSON.stringify({ ok: false, status: 400, body: { error: pluginId } })
          }
          if (method === 'requestPermission') {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: { pending: true },
            })
          }
          return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
        },
      },
    }
    try {
      const result = await requestAlertPermission()
      assert.equal(result.notifications, 'granted')
      assert.equal(result.canScheduleExact, true)
      assert.equal(result.canUseFullScreenIntent, false)
      assert.deepEqual(result.needsSettings, ['full_screen_intent'])
    } finally {
      delete (globalThis as { window?: unknown }).window
    }
  })
})
