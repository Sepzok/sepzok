import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it, mock } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import { installAndroidOssXSlot } from './capability/androidOssXSlot.ts'
import {
  REMIND_NOTIFICATION_AUTO_CLOSE_MS,
  deliverRemindNotification,
  parseRemindMode,
  presentRemindTrayNotification,
  requestRemindPermission,
} from './reminders.ts'

type NotifInstance = {
  close: ReturnType<typeof mock.fn>
  options: NotificationOptions
}

describe('pocket.remind tray notification', () => {
  const instances: NotifInstance[] = []
  let NotifMock: ReturnType<typeof mock.fn>
  let prevNotification: unknown
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    instances.length = 0
    prevNotification = (globalThis as { Notification?: unknown }).Notification
    NotifMock = mock.fn(function MockNotification(
      this: NotifInstance,
      _title: string,
      options?: NotificationOptions,
    ) {
      this.options = options || {}
      this.close = mock.fn()
      instances.push(this)
      return this
    })
    ;(globalThis as { Notification: unknown }).Notification = NotifMock
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  afterEach(() => {
    mock.timers.reset()
    if (prevNotification === undefined) {
      delete (globalThis as { Notification?: unknown }).Notification
    } else {
      ;(globalThis as { Notification: unknown }).Notification = prevNotification
    }
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('sets requireInteraction false and auto-closes', () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    presentRemindTrayNotification('标题', '正文', 'tag-1')
    assert.equal(NotifMock.mock.calls.length, 1)
    const opts = instances[0]!.options
    assert.equal(opts.requireInteraction, false)
    assert.equal(opts.body, '正文')
    assert.equal(opts.tag, 'tag-1')
    assert.equal(instances[0]!.close.mock.calls.length, 0)
    mock.timers.tick(REMIND_NOTIFICATION_AUTO_CLOSE_MS)
    assert.equal(instances[0]!.close.mock.calls.length, 1)
  })

  it('auto-close delay is 6 seconds', () => {
    assert.equal(REMIND_NOTIFICATION_AUTO_CLOSE_MS, 6000)
  })

  it('parseRemindMode defaults to brief and rejects unknown values', () => {
    assert.equal(parseRemindMode(undefined), 'brief')
    assert.equal(parseRemindMode(''), 'brief')
    assert.equal(parseRemindMode('brief'), 'brief')
    assert.equal(parseRemindMode('persist'), 'persist')
    assert.throws(() => parseRemindMode('stay'), /brief|persist/)
    assert.throws(() => parseRemindMode('sticky'), /brief|persist/)
  })

  it('persist web notification stays until dismissed', () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    presentRemindTrayNotification('标题', '正文', 'tag-persist', 'persist')
    assert.equal(instances[0]!.options.requireInteraction, true)
    mock.timers.tick(REMIND_NOTIFICATION_AUTO_CLOSE_MS * 4)
    assert.equal(instances[0]!.close.mock.calls.length, 0)
  })

  it('uses Web Notification when native remindRpc is absent', () => {
    deliverRemindNotification({
      title: '喝水',
      body: '起来接一杯',
      tag: 'web-tag',
    })
    assert.equal(NotifMock.mock.calls.length, 1)
  })

  it('uses pluginCall for alarm-exact on the installed Android app', () => {
    const calls: Array<{ pluginId: string; method: string; body: string }> = []
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'test-token',
      SepzokAndroid: {
        pluginCall: (
          _token: string,
          pluginId: string,
          method: string,
          bodyJson: string,
        ) => {
          calls.push({ pluginId, method, body: bodyJson })
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { presented: true, id: 'r1', tag: 'native-tag' },
          })
        },
      },
    }
    installAndroidOssXSlot()
    deliverRemindNotification({
      id: 'r1',
      appId: 'demo-remind',
      title: '开会',
      body: '五分钟后',
      tag: 'native-tag',
      vibrate: true,
    })
    assert.equal(NotifMock.mock.calls.length, 0)
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.pluginId, 'alarm-exact')
    assert.equal(calls[0]!.method, 'present')
    const body = JSON.parse(calls[0]!.body) as {
      title: string
      appId: string
      mode: string
      autoCloseMs: number
    }
    assert.equal(body.title, '开会')
    assert.equal(body.appId, 'demo-remind')
    assert.equal(body.mode, 'brief')
    assert.equal(body.autoCloseMs, REMIND_NOTIFICATION_AUTO_CLOSE_MS)
  })

  it('requestPermission waits for pocket-remind-permission on the installed app', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'test-token',
      addEventListener: (
        type: string,
        fn: (ev: Event) => void,
      ) => {
        if (type === 'sepzap-remind-permission') {
          queueMicrotask(() => {
            fn(
              new CustomEvent('sepzap-remind-permission', {
                detail: { notifications: 'granted', canScheduleExact: true },
              }),
            )
          })
        }
      },
      removeEventListener: () => {},
      SepzokAndroid: {
        pluginCall: (_token: string, _pluginId: string, method: string) => {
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
    installAndroidOssXSlot()
    const perm = await requestRemindPermission()
    assert.equal(perm, 'granted')
  })

  it('persist native present omits autoCloseMs', () => {
    const calls: Array<{ method: string; body: string }> = []
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'test-token',
      SepzokAndroid: {
        pluginCall: (
          _token: string,
          _pluginId: string,
          method: string,
          bodyJson: string,
        ) => {
          calls.push({ method, body: bodyJson })
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { presented: true },
          })
        },
      },
    }
    installAndroidOssXSlot()
    deliverRemindNotification({
      title: '番茄结束',
      body: '该休息一下',
      tag: 'pomo',
      mode: 'persist',
    })
    assert.equal(NotifMock.mock.calls.length, 0)
    const body = JSON.parse(calls[0]!.body) as {
      mode: string
      autoCloseMs?: number
    }
    assert.equal(body.mode, 'persist')
    assert.equal(body.autoCloseMs, undefined)
  })
})
