import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { clearIssueJournal, listIssues } from './issueJournal.ts'
import {
  __resetShellDebugRingForTests,
  getShellDebugRing,
  getShellDebugSnapshot,
  hostRuntimeProbe,
  isShellDebugHudEnabled,
  reportShellDebug,
  setShellDebugHudEnabled,
} from './shellDebug.ts'

const SERVICE_KEY = 'sepzok.cloud.service.v1'
const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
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
      clear() {
        store.clear()
      },
    },
  })
}

beforeEach(() => {
  mockLocalStorage()
  clearIssueJournal()
  __resetShellDebugRingForTests()
})

afterEach(() => {
  clearIssueJournal()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('shell debug HUD flag', () => {
  it('defaults off and does not follow experienceImprove', () => {
    localStorage.setItem(
      SERVICE_KEY,
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: true,
        autoUpload: false,
      }),
    )
    assert.equal(isShellDebugHudEnabled(), false)
    setShellDebugHudEnabled(true)
    assert.equal(isShellDebugHudEnabled(), true)
    assert.equal(localStorage.getItem('sepzok.debug.shell'), '1')
    setShellDebugHudEnabled(false)
    assert.equal(isShellDebugHudEnabled(), false)
    assert.equal(localStorage.getItem('sepzok.debug.shell'), null)
  })

  it('notifies native heap-sample verbose when the HUD toggles', () => {
    const calls: string[] = []
    const g = globalThis as {
      window?: {
        __sepzokHostBridgeToken?: string
        SepzokAndroid?: { setHeapSampleVerbose: (token: string, on: string) => void }
      }
    }
    const prev = g.window
    g.window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: {
        setHeapSampleVerbose: (token: string, on: string) => {
          assert.equal(token, 'host-token')
          calls.push(on)
        },
      },
    }
    try {
      setShellDebugHudEnabled(true)
      setShellDebugHudEnabled(false)
      assert.deepEqual(calls, ['1', '0'])
    } finally {
      g.window = prev
    }
  })
})

describe('reportShellDebug', () => {
  it('records settings_root_ready without journaling', () => {
    reportShellDebug({
      phase: 'settings_root_ready',
      persist: false,
      data: { ms: 12, via: 'history.back', from: 'online' },
    })
    assert.equal(listIssues().length, 0)
    const snap = getShellDebugSnapshot()
    assert.ok(snap)
    assert.equal(snap!.phase, 'settings_root_ready')
    assert.equal(snap!.data?.ms, 12)
    assert.equal(snap!.data?.via, 'history.back')
  })

  it('records settings_root_painted without journaling', () => {
    reportShellDebug({
      phase: 'settings_root_painted',
      persist: false,
      data: { paintMs: 40, layoutMs: 1, via: 'popstate', from: 'online' },
    })
    assert.equal(listIssues().length, 0)
    assert.equal(getShellDebugSnapshot()?.phase, 'settings_root_painted')
    assert.equal(getShellDebugSnapshot()?.data?.paintMs, 40)
  })

  it('keeps last snapshot even when experienceImprove is off', () => {
    reportShellDebug({
      phase: 'landscape_open',
      appId: 'app_1',
      data: { presentation: 'standalone' },
    })
    assert.equal(listIssues().length, 0)
    const snap = getShellDebugSnapshot()
    assert.ok(snap)
    assert.equal(snap!.phase, 'landscape_open')
    assert.equal(snap!.appId, 'app_1')
  })

  it('does not journal when experienceImprove is off', () => {
    reportShellDebug({
      phase: 'landscape_open',
      appId: 'app_1',
      data: { presentation: 'standalone' },
    })
    assert.equal(listIssues().length, 0)
  })

  it('does not journal routine navigation when experienceImprove is on', () => {
    localStorage.setItem(
      SERVICE_KEY,
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: true,
        autoUpload: false,
      }),
    )
    reportShellDebug({
      phase: 'landscape_peel',
      message: 'standalone → workbench',
      appId: 'app_land',
      data: { from: 'standalone', to: 'workbench' },
    })
    reportShellDebug({
      phase: 'popstate',
      appId: 'app_land',
      data: { fromView: 'run', toView: 'scene' },
    })
    reportShellDebug({
      phase: 'open_run',
      appId: 'app_land',
    })
    assert.equal(listIssues().length, 0)
    assert.equal(getShellDebugRing().length, 3)
  })

  it('journals real nav failures when experienceImprove is on', () => {
    localStorage.setItem(
      SERVICE_KEY,
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: true,
        autoUpload: false,
      }),
    )
    reportShellDebug({
      phase: 'orientation_fail',
      message: 'native reject',
      appId: 'app_land',
    })
    reportShellDebug({
      phase: 'studio_blank',
      message: 'studio missing app',
      appId: 'app_land',
    })
    reportShellDebug({
      phase: 'back_unhandled',
      data: { view: 'run', depth: 0 },
    })
    const issues = listIssues()
    assert.equal(issues.length, 3)
    assert.ok(issues.every((row) => row.kind === 'shell'))
    assert.ok(issues.every((row) => row.tags.includes('shell_debug')))
    assert.deepEqual(
      issues.map((row) => row.tags[1]),
      ['orientation_fail', 'studio_blank', 'back_unhandled'],
    )
  })

  it('accepts keepalive phases', () => {
    reportShellDebug({
      phase: 'keepalive_start',
      message: 'studio-agent',
      data: { kind: 'studio-agent', token: 'tok-1' },
    })
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_start')
    reportShellDebug({
      phase: 'keepalive_skip',
      message: 'studio-agent no-bridge',
      data: { kind: 'studio-agent', reason: 'no-bridge' },
    })
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_skip')
    reportShellDebug({
      phase: 'keepalive_stop',
      message: 'studio-agent',
      data: { kind: 'studio-agent', hadToken: true },
    })
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_stop')
    reportShellDebug({
      phase: 'keepalive_resume',
      message: 'killed',
      data: { fate: 'killed' },
    })
    assert.equal(getShellDebugSnapshot()?.phase, 'keepalive_resume')
  })

  it('studio_leave snapshots without journaling when persist is false', () => {
    localStorage.setItem(
      SERVICE_KEY,
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: true,
        autoUpload: false,
      }),
    )
    reportShellDebug({
      phase: 'studio_leave',
      persist: false,
      data: { step: 'start', via: 'system-back', hist: 4, histView: 'studio' },
    })
    assert.equal(getShellDebugSnapshot()?.phase, 'studio_leave')
    assert.equal(getShellDebugSnapshot()?.data?.step, 'start')
    assert.equal(listIssues().length, 0)
    assert.equal(getShellDebugRing().at(-1)?.phase, 'studio_leave')
  })

  it('settings phases snapshot without journaling when persist is false', () => {
    localStorage.setItem(
      SERVICE_KEY,
      JSON.stringify({
        profile: 'offline',
        selfhostApiBase: '',
        legalAcceptedVersion: null,
        experienceImprove: true,
        autoUpload: false,
      }),
    )
    reportShellDebug({
      phase: 'settings_back',
      persist: false,
      data: { from: 'online-webhook', to: 'developer-hub' },
    })
    assert.equal(getShellDebugSnapshot()?.phase, 'settings_back')
    assert.equal(listIssues().length, 0)
    assert.equal(getShellDebugRing().at(-1)?.phase, 'settings_back')
  })
})

describe('hostRuntimeProbe', () => {
  it('reads Android process memory from SepzokAndroid.memoryInfo', () => {
    const g = globalThis as unknown as {
      window?: { SepzokAndroid?: { memoryInfo: () => string } }
    }
    const prev = g.window
    g.window = {
      SepzokAndroid: {
        memoryInfo: () =>
          JSON.stringify({
            pssMB: 420,
            availMB: 180,
            totalMB: 8000,
            thresholdMB: 350,
            lowMem: 1,
            javaUsedMB: 64,
            javaMaxMB: 256,
          }),
      },
    }
    try {
      __resetShellDebugRingForTests()
      const probe = hostRuntimeProbe()
      assert.equal(probe.pssMB, 420)
      assert.equal(probe.availMB, 180)
      assert.equal(probe.totalMB, 8000)
      assert.equal(probe.lowMem, 1)
      assert.equal(probe.javaUsedMB, 64)
      assert.equal(probe.javaMaxMB, 256)
      const skipped = hostRuntimeProbe({ nativeMem: false })
      assert.equal(skipped.pssMB, undefined)
    } finally {
      g.window = prev
    }
  })

  it('reads last system-back wait from window.__sepzokBackWaitMs', () => {
    const g = globalThis as {
      window?: { __sepzokBackWaitMs?: number }
    }
    const prev = g.window
    g.window = { __sepzokBackWaitMs: 640 }
    try {
      const probe = hostRuntimeProbe({ nativeMem: false })
      assert.equal(probe.backWaitMs, 640)
    } finally {
      g.window = prev
    }
  })
})
