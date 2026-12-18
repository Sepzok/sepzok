import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installAndroidOssXSlot } from '../capability/androidOssXSlot.ts'
import { resetTaskKeepAliveDocumentStateForTests } from '../taskKeepAlive.ts'
import {
  handleKeepAliveBridgeRequest,
  resetLightAppKeepAliveForTests,
} from './lightAppKeepAlive.ts'

afterEach(() => {
  resetLightAppKeepAliveForTests()
  resetTaskKeepAliveDocumentStateForTests()
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

function req(
  method: string,
  params?: Record<string, unknown>,
): Parameters<typeof handleKeepAliveBridgeRequest>[1] {
  return {
    source: 'sepzap-keepalive',
    type: 'request',
    id: 1,
    method,
    params,
  }
}

function installAndroidBridge(
  rpc: (this: unknown, ...args: unknown[]) => string,
  extras?: {
    permissionRpc?: (this: unknown, ...args: unknown[]) => string
  },
) {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
  const bus = new EventTarget()
  const bridge: Record<string, unknown> = {
    canPinShortcut: () => false,
    pinShortcut: () => undefined,
    taskKeepAliveRpc: function taskKeepAliveRpc(
      this: unknown,
      ...args: unknown[]
    ) {
      if (this !== bridge) {
        throw new Error(
          "Java bridge method can't be invoked on a non-injected object",
        )
      }
      return rpc.apply(this, args)
    },
  }
  if (extras?.permissionRpc) {
    const perm = extras.permissionRpc
    bridge.pluginCall = function pluginCall(
      this: unknown,
      ...args: unknown[]
    ) {
      if (this !== bridge) {
        throw new Error(
          "Java bridge method can't be invoked on a non-injected object",
        )
      }
      if (args[1] !== 'host-permissions') {
        throw new Error(String(args[1]))
      }
      return perm.call(this, args[0], args[2], args[3])
    }
  }
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 'host-token',
    SepzokAndroid: bridge,
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  installAndroidOssXSlot()
}

describe('lightAppKeepAlive', () => {
  it('reports unsupported without native bridge and start fails honestly', async () => {
    const cap = await handleKeepAliveBridgeRequest('app-1', req('getCapabilities'))
    assert.deepEqual(cap, {
      available: false,
      persistent: false,
      shortLived: false,
      reason: 'unsupported',
    })
    await assert.rejects(
      () => handleKeepAliveBridgeRequest('app-1', req('start', { title: '对讲' })),
      /不能在切走后继续运行/,
    )
  })

  it('starts one lease per app and reuses token on second start', async () => {
    const calls: string[] = []
    installAndroidBridge((_token, method, bodyJson) => {
      calls.push(`${method}:${bodyJson}`)
      if (method === 'available') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { available: true, persistent: true, count: 1 },
        })
      }
      if (method === 'start') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { token: 'tok-app', count: 1, kind: 'light-app' },
        })
      }
      if (method === 'update' || method === 'stop') {
        return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const cap = (await handleKeepAliveBridgeRequest(
      'app-1',
      req('getCapabilities'),
    )) as {
      available: boolean
      persistent: boolean
    }
    assert.equal(cap.available, true)
    assert.equal(cap.persistent, true)
    const first = (await handleKeepAliveBridgeRequest(
      'app-1',
      req('start', { title: '对讲进行中', text: '正在通话' }),
    )) as { token: string }
    assert.equal(first.token, 'tok-app')
    assert.match(calls.find((c) => c.startsWith('start:')) || '', /light-app/)
    assert.match(calls.find((c) => c.startsWith('start:')) || '', /app-1/)
    const second = (await handleKeepAliveBridgeRequest(
      'app-1',
      req('start', { text: '还在' }),
    )) as { token: string }
    assert.equal(second.token, 'tok-app')
    assert.equal(calls.filter((c) => c.startsWith('start:')).length, 1)
    assert.ok(calls.some((c) => c.startsWith('update:')))
    await handleKeepAliveBridgeRequest('app-1', req('stop'))
    assert.ok(calls.some((c) => c.startsWith('stop:')))
  })

  it('reacquires when native leases were swept', async () => {
    let starts = 0
    installAndroidBridge((_token, method) => {
      if (method === 'available') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { available: true, persistent: true, count: starts === 1 ? 0 : 1 },
        })
      }
      if (method === 'start') {
        starts += 1
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { token: `tok-${starts}`, count: 1, kind: 'light-app' },
        })
      }
      return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
    })
    const first = (await handleKeepAliveBridgeRequest(
      'app-1',
      req('start', { title: '对讲' }),
    )) as { token: string }
    assert.equal(first.token, 'tok-1')
    const second = (await handleKeepAliveBridgeRequest(
      'app-1',
      req('start', { title: '对讲' }),
    )) as { token: string }
    assert.equal(second.token, 'tok-2')
    assert.equal(starts, 2)
  })

  it('surfaces native start failure instead of a silent token', async () => {
    installAndroidBridge(() => {
      return JSON.stringify({
        ok: false,
        status: 403,
        body: { error: '无法启动前台保活服务：denied' },
      })
    })
    await assert.rejects(
      () => handleKeepAliveBridgeRequest('app-1', req('start', { title: '对讲' })),
      /无法启动前台保活服务/,
    )
  })

  it('requests notification permission before native FGS start', async () => {
    const order: string[] = []
    installAndroidBridge(
      (_token, method) => {
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available: true, persistent: true, count: 0 },
          })
        }
        if (method === 'start') {
          order.push('keepalive-start')
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { token: 'tok-perm', count: 1, kind: 'light-app' },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
      },
      {
        permissionRpc(_token, method) {
          if (method === 'status') {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: {
                group: 'notifications',
                status: order.includes('perm-request') ? 'granted' : 'prompt',
              },
            })
          }
          assert.equal(method, 'request')
          order.push('perm-request')
          queueMicrotask(() => {
            window.dispatchEvent(
              new CustomEvent('sepzok-host-permission', {
                detail: { group: 'notifications', granted: true },
              }),
            )
          })
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { pending: true, group: 'notifications' },
          })
        },
      },
    )
    const started = (await handleKeepAliveBridgeRequest(
      'app-1',
      req('start', { title: '对讲' }),
    )) as { token: string }
    assert.equal(started.token, 'tok-perm')
    assert.deepEqual(order, ['perm-request', 'keepalive-start'])
  })
})
