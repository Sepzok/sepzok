import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { canUseAppLogHost, dumpAppLog } from './appLogHost.ts'

describe('app log host', () => {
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

  it('is unavailable without the native bridge', () => {
    ;(globalThis as { window: unknown }).window = {}
    assert.equal(canUseAppLogHost(), false)
    assert.throws(() => dumpAppLog(), /在浏览器里无法查看本机日志/)
  })

  it('dumps through appLogRpc on the bridge object', () => {
    const bridge = {
      appLogRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(method, 'dump')
        return JSON.stringify({
          ok: true,
          status: 200,
          body: {
            available: true,
            text: 'PocketBridge uncaught method=setCurrent',
            truncated: true,
            lineCount: 1,
          },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(canUseAppLogHost(), true)
    const dump = dumpAppLog()
    assert.equal(dump.text.includes('PocketBridge'), true)
    assert.equal(dump.truncated, true)
    assert.equal(dump.lineCount, 1)
  })
})
