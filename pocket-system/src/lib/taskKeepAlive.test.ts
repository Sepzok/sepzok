import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { getShellDebugSnapshot } from './diagnostics/shellDebug.ts'
import {
  acquireTaskKeepAlive,
  ensureTaskKeepAliveNotificationPermission,
  isTaskKeepAliveBridgeAvailable,
  queryTaskKeepAliveCount,
  releaseAllTaskKeepAlive,
  releaseTaskKeepAlive,
  resetTaskKeepAliveDocumentStateForTests,
  sweepOrphanTaskKeepAlive,
  syncTaskKeepAliveOnForeground,
  TASK_KEEPALIVE_AI_STREAM_DEBOUNCE_MS,
  transferStudioKeepAlive,
  updateTaskKeepAlive,
} from './taskKeepAlive.ts'
import { createPlanCountdownLease, PLAN_HANDOFF_TIMEOUT_MS } from './studio/planCountdownLease.ts'
import { STUDIO_RUN_LEASE_KEY, writeStudioRunLease } from './studioRunLease.ts'
import { installAndroidOssXSlot } from './capability/androidOssXSlot.ts'

afterEach(() => {
  resetTaskKeepAliveDocumentStateForTests()
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

function installAndroidBridge(
  rpc: (this: unknown, ...args: unknown[]) => string,
  extras?: {
    studioAgentRpc?: (this: unknown, ...args: unknown[]) => string
  },
) {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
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
  if (extras?.studioAgentRpc) {
    const studio = extras.studioAgentRpc
    bridge.studioAgentRpc = function studioAgentRpc(
      this: unknown,
      ...args: unknown[]
    ) {
      if (this !== bridge) {
        throw new Error(
          "Java bridge method can't be invoked on a non-injected object",
        )
      }
      return studio.apply(this, args)
    }
  }
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 'host-token',
    SepzokAndroid: bridge,
  }
  return bridge
}

function installMemoryStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
    },
  })
  return store
}

function keepAliveEnvelope(
  method: string,
  count: number,
): string {
  if (method === 'available') {
    return JSON.stringify({
      ok: true,
      status: 200,
      body: { available: true, count },
    })
  }
  if (method === 'stopAll') {
    return JSON.stringify({
      ok: true,
      status: 200,
      body: { stopped: count, count: 0 },
    })
  }
  return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
}

describe('automatic plan countdown', () => {
  function scenario() {
    const app = { current: { id: 'demo', createPlan: { revision: 2 } } }
    const stop = { current: 0 }
    const lease = createPlanCountdownLease(app, stop)
    const stopped: string[] = []
    let starts = 0
    installAndroidBridge((_auth, method, raw) => {
      if (method === 'start') return JSON.stringify({ ok: true, status: 200, body: { token: String(++starts) } })
      if (method === 'stop') stopped.push(JSON.parse(String(raw)).token)
      return keepAliveEnvelope('available', starts - stopped.length)
    })
    const park = () => {
      const first = acquireTaskKeepAlive('studio-agent')
      lease.park(first, lease.key())
      releaseTaskKeepAlive(first)
    }
    return { app, stop, lease, stopped, park }
  }

  it('extends the wait on hold and expires only the unclaimed handle', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { lease, stopped, park } = scenario()
    park()
    t.mock.timers.tick(2500)
    lease.renew(lease.key())
    t.mock.timers.tick(PLAN_HANDOFF_TIMEOUT_MS - 1)
    assert.deepEqual(stopped, [])
    t.mock.timers.tick(1)
    assert.deepEqual(stopped, ['1'])
    assert.equal(lease.claim(lease.key()), undefined)
  })

  it('does not release a transferred run on cancel, old deadline or a replacement', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { lease, stopped, park } = scenario()
    park()
    const next = lease.claim(lease.key())
    assert.equal(next?.token, '1')
    lease.cancel()
    park()
    t.mock.timers.tick(PLAN_HANDOFF_TIMEOUT_MS)
    assert.deepEqual(stopped, ['2'])
    releaseTaskKeepAlive(next)
    assert.deepEqual(stopped, ['2', '1'])
  })

  it('rejects a replaced permission callback even after returning to the original app', () => {
    const { lease, app } = scenario()
    const first = lease.key()
    assert.equal(lease.requestPermission(first), true)
    app.current.id += 'x'
    const second = lease.key()
    assert.equal(lease.requestPermission(second), true)
    app.current.id = first.appId
    assert.equal(lease.current(first), true)
    assert.equal(lease.finishPermission(first), false)
    app.current.id = second.appId
    assert.equal(lease.finishPermission(second), true)
  })

  it('ignores stale app, revision and stop epochs, including concurrent permission callbacks', () => {
    const { lease, stopped, park, app, stop } = scenario()
    for (const change of [() => app.current.id += 'x', () => app.current.createPlan.revision++, () => stop.current++]) {
      const old = lease.key()
      park()
      assert.equal(lease.requestPermission(old), true)
      assert.equal(lease.requestPermission(lease.key()), false)
      change()
      assert.equal(lease.claim(old), undefined)
      assert.equal(lease.claim(lease.key()), undefined)
      lease.discardStale()
      const next = lease.key()
      assert.equal(lease.requestPermission(next), true)
      assert.equal(lease.finishPermission(old), false)
      assert.equal(lease.requestPermission(lease.key()), false)
      assert.equal(lease.finishPermission(next), true)
    }
    park()
    lease.cancel()
    lease.cancel()
    assert.deepEqual(stopped, ['1', '2', '3', '4'])
  })
})

describe('taskKeepAlive', () => {
  it('hands Studio through planning and generation without restarting or stopping other work', () => {
    const active = new Set<string>()
    let starts = 0
    installAndroidBridge((_token, method, json) => {
      const body = JSON.parse(String(json))
      if (method === 'start') {
        const token = String(++starts)
        active.add(token)
        return JSON.stringify({ ok: true, status: 200, body: { token } })
      }
      if (method === 'stop') active.delete(body.token)
      return keepAliveEnvelope('available', active.size)
    })
    const planning = acquireTaskKeepAlive('studio-agent')
    const concurrent = acquireTaskKeepAlive('studio-agent')
    const generation = transferStudioKeepAlive(planning)
    assert.equal(generation?.token, '1')
    assert.equal(transferStudioKeepAlive(planning), undefined)
    releaseTaskKeepAlive(planning)
    assert.equal(queryTaskKeepAliveCount(), 2)
    releaseTaskKeepAlive(concurrent)
    assert.deepEqual([...active], ['1'])
    assert.equal(starts, 2)
    const followUp = transferStudioKeepAlive(generation!)
    releaseTaskKeepAlive(generation)
    assert.equal(queryTaskKeepAliveCount(), 1)
    releaseTaskKeepAlive(followUp)
    releaseTaskKeepAlive(followUp)
    assert.equal(queryTaskKeepAliveCount(), 0)
  })

  it('retries a rejected Studio start on foreground and never revives a stopped task', () => {
    let starts = 0
    let stops = 0
    installAndroidBridge((_token, method) => {
      if (method === 'start') {
        if (++starts === 1) return JSON.stringify({ ok: false, status: 403, body: {} })
        return JSON.stringify({ ok: true, status: 200, body: { token: 'retry' } })
      }
      if (method === 'stop') stops++
      return keepAliveEnvelope('available', 0)
    })
    const denied = acquireTaskKeepAlive('studio-agent')
    assert.equal(transferStudioKeepAlive(denied), undefined)
    const resumed = syncTaskKeepAliveOnForeground(denied)
    assert.equal(resumed?.token, 'retry')
    releaseTaskKeepAlive(resumed)
    assert.equal(syncTaskKeepAliveOnForeground(resumed)?.token, null)
    assert.equal(starts, 2)
    assert.equal(stops, 1)
  })

  it('reports unavailable without Android bridge', () => {
    assert.equal(isTaskKeepAliveBridgeAvailable(), false)
    const handle = acquireTaskKeepAlive('studio-agent')
    assert.equal(handle.token, null)
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_skip')
    releaseTaskKeepAlive(handle)
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_stop')
  })

  it('starts studio-agent immediately via member call', () => {
    const calls: string[] = []
    installAndroidBridge((_token, method, bodyJson) => {
      calls.push(`${method}:${bodyJson}`)
      if (method === 'start') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { token: 'tok-1', count: 1 },
        })
      }
      if (method === 'stop') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { stopped: true, count: 0 },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    assert.equal(isTaskKeepAliveBridgeAvailable(), true)
    const handle = acquireTaskKeepAlive('studio-agent', { text: 'eta' })
    assert.equal(handle.token, 'tok-1')
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_start')
    assert.equal(calls.length, 1)
    assert.match(calls[0]!, /^start:/)
    assert.match(calls[0]!, /studio-agent/)
    releaseTaskKeepAlive(handle)
    assert.equal(handle.released, true)
    assert.equal(handle.token, null)
    assert.equal(calls.length, 2)
    assert.match(calls[1]!, /^stop:/)
    assert.match(calls[1]!, /tok-1/)
  })

  it('does not throw when native start fails', () => {
    installAndroidBridge(() => {
      return JSON.stringify({
        ok: false,
        status: 403,
        body: { error: 'cannot start' },
      })
    })
    const handle = acquireTaskKeepAlive('studio-agent')
    assert.equal(handle.token, null)
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_skip')
    assert.match(String(getShellDebugSnapshot()?.message || ''), /cannot start/)
    releaseTaskKeepAlive(handle)
  })

  it('debounces ai-stream and cancels before start', async () => {
    const calls: string[] = []
    installAndroidBridge((_token, method, bodyJson) => {
      calls.push(`${method}:${String(bodyJson)}`)
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { token: 'tok-stream', count: 1 },
      })
    })
    const handle = acquireTaskKeepAlive('ai-stream')
    assert.equal(handle.token, null)
    assert.equal(calls.length, 0)
    releaseTaskKeepAlive(handle)
    await new Promise((r) =>
      setTimeout(r, TASK_KEEPALIVE_AI_STREAM_DEBOUNCE_MS + 50),
    )
    assert.equal(calls.length, 0)
    assert.equal(handle.token, null)
  })

  it('starts ai-stream after debounce', async () => {
    const calls: string[] = []
    installAndroidBridge((_token, method, bodyJson) => {
      calls.push(`${method}:${String(bodyJson)}`)
      if (method === 'start') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { token: 'tok-d', count: 1 },
        })
      }
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { stopped: true, count: 0 },
      })
    })
    const handle = acquireTaskKeepAlive('ai-stream', {}, { debounceMs: 30 })
    assert.equal(handle.token, null)
    await new Promise((r) => setTimeout(r, 60))
    assert.equal(handle.token, 'tok-d')
    assert.equal(calls.length, 1)
    assert.match(calls[0]!, /ai-stream/)
    updateTaskKeepAlive(handle, { text: 'more' })
    assert.equal(calls.length, 2)
    assert.match(calls[1]!, /^update:/)
    releaseTaskKeepAlive(handle)
    assert.equal(calls.length, 3)
    assert.match(calls[2]!, /^stop:/)
  })

  it('buffers update while debouncing', async () => {
    const calls: string[] = []
    installAndroidBridge((_token, method, bodyJson) => {
      calls.push(`${method}:${String(bodyJson)}`)
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { token: 'tok-u', count: 1 },
      })
    })
    const handle = acquireTaskKeepAlive('ai-stream', {}, { debounceMs: 40 })
    updateTaskKeepAlive(handle, { text: 'pending-text' })
    await new Promise((r) => setTimeout(r, 70))
    assert.equal(calls.length, 1)
    assert.match(calls[0]!, /pending-text/)
    releaseTaskKeepAlive(handle)
  })

  it('sweeps orphan native leases when this document has none', () => {
    const calls: string[] = []
    installAndroidBridge((_token, method) => {
      calls.push(String(method))
      return keepAliveEnvelope(String(method), 1)
    })
    assert.equal(queryTaskKeepAliveCount(), 1)
    sweepOrphanTaskKeepAlive()
    assert.ok(calls.includes('stopAll'))
    sweepOrphanTaskKeepAlive()
    assert.equal(calls.filter((m) => m === 'stopAll').length, 1)
  })

  it('sweeps leftover FGS when only a storage lease remains', () => {
    const store = installMemoryStorage()
    writeStudioRunLease({ appId: 'app_1', startedAt: 1 })
    const calls: string[] = []
    installAndroidBridge((_token, method) => {
      calls.push(String(method))
      return keepAliveEnvelope(String(method), 1)
    })
    sweepOrphanTaskKeepAlive()
    assert.ok(calls.includes('stopAll'))
    assert.ok(store.has(STUDIO_RUN_LEASE_KEY))
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: undefined,
    })
  })

  it('stopAll on idle sweep even when native count is already 0', () => {
    const calls: string[] = []
    installAndroidBridge((_token, method) => {
      calls.push(String(method))
      return keepAliveEnvelope(String(method), 0)
    })
    sweepOrphanTaskKeepAlive()
    assert.ok(calls.includes('stopAll'))
  })

  it('holds FGS only while native Studio phase is running', () => {
    installMemoryStorage()
    writeStudioRunLease({
      appId: 'app_1',
      startedAt: 1,
      nativeRunId: 'run-1',
    })
    let phase = 'running'
    const calls: string[] = []
    installAndroidBridge(
      (_token, method) => {
        calls.push(String(method))
        return keepAliveEnvelope(String(method), 1)
      },
      {
        studioAgentRpc(_token, method, bodyJson) {
          assert.equal(method, 'status')
          assert.match(String(bodyJson), /run-1/)
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { runId: 'run-1', phase },
          })
        },
      },
    )
    sweepOrphanTaskKeepAlive()
    sweepOrphanTaskKeepAlive()
    assert.ok(!calls.includes('stopAll'))
    phase = 'awaiting_user'
    sweepOrphanTaskKeepAlive()
    assert.ok(calls.includes('stopAll'))
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: undefined,
    })
  })

  it('reacquires when foreground sync sees native count 0', () => {
    let count = 0
    installAndroidBridge((_token, method) => {
      if (method === 'start') {
        count = 1
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { token: 'tok-a', count: 1 },
        })
      }
      if (method === 'available') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { available: true, count },
        })
      }
      if (method === 'stop') {
        count = 0
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { stopped: true, count: 0 },
        })
      }
      return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
    })
    const first = acquireTaskKeepAlive('studio-agent')
    assert.equal(first.token, 'tok-a')
    count = 0
    const next = syncTaskKeepAliveOnForeground(first)
    assert.ok(next)
    assert.equal(next!.token, 'tok-a')
    assert.equal(first.released, true)
    releaseAllTaskKeepAlive()
  })

  it('requests notification permission when the FGS shade would otherwise hide', async () => {
    const permCalls: string[] = []
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bus = new EventTarget()
    const bridge = {
      canPinShortcut: () => false,
      pinShortcut: () => undefined,
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        assert.equal(pluginId, 'host-permissions')
        permCalls.push(String(method))
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { group: 'notifications', status: 'prompt' },
          })
        }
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
      taskKeepAliveRpc(this: unknown, _token: string, method: string) {
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available: true, count: 0 },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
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
    await ensureTaskKeepAliveNotificationPermission()
    assert.ok(permCalls.includes('status'))
    assert.ok(permCalls.includes('request'))
  })

  it('uses SepzokIos.taskKeepAliveRpc on the installed iOS app', () => {
    const calls: string[] = []
    const bridge = {
      taskKeepAliveRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) throw new Error('must call on bridge')
        calls.push(method)
        if (method === 'start') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { token: 'ios-tok', count: 1 },
          })
        }
        if (method === 'stop') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { stopped: true, count: 0 },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokIos: bridge,
    }
    assert.equal(isTaskKeepAliveBridgeAvailable(), true)
    const handle = acquireTaskKeepAlive('studio-agent')
    assert.equal(handle.token, 'ios-tok')
    releaseTaskKeepAlive(handle)
    assert.deepEqual(calls, ['start', 'stop'])
  })
})

describe('taskKeepAlive Android WebView pin wiring', () => {
  const read = (rel: string) =>
    readFileSync(new URL(rel, import.meta.url), 'utf8')

  const main = read(
    '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
  )
  const core = read(
    '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/keepalive/TaskKeepAliveCore.kt',
  )
  const service = read(
    '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/keepalive/TaskKeepAliveService.kt',
  )
  const manifest = read(
    '../../apps/mobile-shell/android/app/src/main/AndroidManifest.xml',
  )

  it('pins the WebView renderer from lease count, not studio kind only', () => {
    assert.match(main, /setRendererPriorityPolicy/)
    assert.match(main, /RENDERER_PRIORITY_IMPORTANT/)
    assert.match(main, /KeepAliveWebViewPolicy\.waivedWhenNotVisible\(leaseCount\)/)
    assert.match(main, /SDK_INT < Build\.VERSION_CODES\.O/)
    assert.match(main, /hasActiveLeases\(\)/)
    assert.match(main, /isDestroyed/)
    assert.doesNotMatch(
      main.slice(main.indexOf('applyTaskKeepAliveWebViewPolicy')),
      /KIND_STUDIO/,
    )
    assert.doesNotMatch(main, /webView\.onPause\(/)
  })

  it('emits lease count on timeout and startForeground failure', () => {
    assert.match(core, /fun onServiceTimeout/)
    const timeoutAt = core.indexOf('fun onServiceTimeout')
    const timeoutBlock = core.slice(timeoutAt, timeoutAt + 360)
    assert.match(timeoutBlock, /mutateTokens/)
    assert.match(timeoutBlock, /stopServiceLocked/)
    const failedAt = core.indexOf('fun onStartForegroundFailed')
    const failedBlock = core.slice(failedAt, failedAt + 900)
    assert.match(failedBlock, /mutateTokens/)
    assert.match(core, /emitLeaseCount\(count\)/)
    assert.match(core, /setLeaseCountListener/)
  })

  it('drops the shade item when the foreground service stops or idles', () => {
    assert.match(service, /STOP_FOREGROUND_REMOVE/)
    const destroyAt = service.indexOf('override fun onDestroy')
    const destroyBlock = service.slice(destroyAt, destroyAt + 420)
    assert.match(destroyBlock, /stopForeground\(STOP_FOREGROUND_REMOVE\)/)
    const timeoutAt = service.indexOf('override fun onTimeout')
    const timeoutBlock = service.slice(timeoutAt, timeoutAt + 360)
    assert.match(timeoutBlock, /stopForeground\(STOP_FOREGROUND_REMOVE\)/)
    const availableAt = core.indexOf('private fun available')
    assert.ok(availableAt > 0)
    assert.match(core.slice(availableAt, availableAt + 280), /stopServiceLocked/)
    const client = read('./taskKeepAlive.ts')
    assert.match(client, /native-run-holds-fgs/)
    assert.match(client, /phase === 'running'/)
    assert.doesNotMatch(client, /lease-holds-fgs/)
  })

  it('holds a CPU wake lock for the foreground service lifetime', () => {
    assert.match(service, /PARTIAL_WAKE_LOCK/)
    assert.match(service, /acquireCpuWakeLock\(\)/)
    assert.match(service, /startForegroundWithType/)
    const startAt = service.indexOf('fun onStartCommand')
    const startBlock = service.slice(startAt, service.indexOf('return START_NOT_STICKY'))
    assert.ok(startBlock.indexOf('startForegroundWithType') >= 0)
    assert.ok(startBlock.indexOf('acquireCpuWakeLock()') > startBlock.indexOf('startForegroundWithType'))
    assert.match(startBlock, /CPU wake lock failed/)
    assert.match(service, /override fun onDestroy/)
    const destroyAt = service.indexOf('override fun onDestroy')
    const destroyBlock = service.slice(destroyAt, destroyAt + 420)
    assert.match(destroyBlock, /releaseCpuWakeLock/)
    assert.match(destroyBlock, /stopForeground\(STOP_FOREGROUND_REMOVE\)/)
    assert.match(manifest, /android\.permission\.WAKE_LOCK/)
  })

  it('unregisters the lease listener and resumes timers while pinned', () => {
    assert.match(core, /fun clearLeaseCountListener/)
    assert.match(core, /leaseCountListener === listener/)
    assert.match(core, /fun clearWebViewResumeListener/)
    assert.match(core, /webViewResumeListener === listener/)
    const destroyAt = main.indexOf('override fun onDestroy')
    const destroyEnd = main.indexOf('super.onDestroy()', destroyAt)
    const destroyBlock = main.slice(destroyAt, destroyEnd)
    assert.match(destroyBlock, /clearLeaseCountListener\(keepAliveLeaseListener\)/)
    assert.match(destroyBlock, /clearWebViewResumeListener\(keepAliveResumeListener\)/)
    assert.doesNotMatch(destroyBlock, /setLeaseCountListener\(null\)/)
    assert.match(main, /onPause/)
    const resumeAt = main.indexOf('override fun onResume')
    assert.ok(resumeAt > 0)
    assert.match(main.slice(resumeAt, resumeAt + 900), /resumeWebViewForKeepAlive\(\)/)
    const pauseAt = main.indexOf('override fun onPause')
    const pauseBlock = main.slice(pauseAt, pauseAt + 900)
    assert.match(pauseBlock, /resumeWebViewForKeepAlive\(\)/)
    assert.match(pauseBlock, /hasActiveLeases\(\)/)
    const stopAt = main.indexOf('override fun onStop')
    assert.ok(stopAt > 0)
    assert.match(main.slice(stopAt, stopAt + 500), /resumeWebViewForKeepAlive\(\)/)
    assert.match(service, /startResumeTick\(\)/)
    assert.match(service, /requestWebViewResume\(\)/)
    assert.match(service, /RESUME_TICK_MS/)
    assert.match(core, /CHANNEL_ID = "zaoget_task_keepalive"/)
    assert.match(core, /IMPORTANCE_DEFAULT/)
    assert.doesNotMatch(core, /setSilent\(true\)/)
    assert.doesNotMatch(core, /pocket_task_keepalive/)
    assert.doesNotMatch(core, /IMPORTANCE_LOW/)
    assert.match(core, /setPriority\(NotificationCompat\.PRIORITY_DEFAULT\)/)
  })
})

describe('taskKeepAlive permission call sites', () => {
  it('gateway chat stream requests notifications before FGS acquire', () => {
    const client = readFileSync(new URL('./gateway/client.ts', import.meta.url), 'utf8')
    const ensureAt = client.indexOf('await ensureTaskKeepAliveNotificationPermission()')
    const acquireAt = client.indexOf("acquireTaskKeepAlive('ai-stream')")
    assert.ok(ensureAt >= 0)
    assert.ok(acquireAt > ensureAt)
  })
})

