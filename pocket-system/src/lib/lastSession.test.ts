import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  LAST_SESSION_BOOT_ATTEMPT_KEY,
  LAST_SESSION_KEY,
  abandonFailedLastSession,
  appViewFromHistoryView,
  bootLastSession,
  captureLastSession,
  collapseLastSession,
  clearLastSession,
  consumeBootRestoreAttempt,
  hasLaunchOverride,
  isShortcutLaunchSession,
  lastSessionNeedsAppId,
  lastSessionRunStackDepth,
  markFreshStartAfterUpdate,
  markLastSessionBootStable,
  markShortcutLaunchSession,
  FRESH_START_AFTER_UPDATE_KEY,
  parseLastSession,
  persistLastSession,
  readForceHomeQuery,
  readLastSession,
  resetBootAttemptConsideredThisLoad,
  resetShortcutLaunchSession,
  resolveColdStartSession,
  seedLastSessionHistory,
  shouldSkipLastSessionWrite,
} from './lastSession.ts'
import { readPocketHistoryState, replacePocketView } from './navHistory.ts'
import { beginHostUi, endHostUi, resetHostUiLane } from './hostUiLane.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  resetShortcutLaunchSession()
  resetBootAttemptConsideredThisLoad()
  resetHostUiLane()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
})

afterEach(() => {
  mem.clear()
  resetHostUiLane()
})

describe('lastSession', () => {
  it('captures run with app id and drops gate views', () => {
    assert.deepEqual(
      captureLastSession({
        view: 'run',
        appId: 'app-1',
        presentation: 'standalone',
      }),
      { view: 'run', appId: 'app-1', presentation: 'standalone' },
    )
    assert.equal(captureLastSession({ view: 'onboarding' }), null)
    assert.equal(captureLastSession({ view: 'invite' }), null)
    assert.equal(captureLastSession({ view: 'run' }), null)
    assert.deepEqual(captureLastSession({ view: 'home' }), { view: 'scene' })
    assert.deepEqual(captureLastSession({ view: 'draw' }), { view: 'scene' })
    assert.deepEqual(captureLastSession({ view: 'voxel' }), { view: 'scene' })
    assert.deepEqual(captureLastSession({ view: 'studio', appId: 's1' }), {
      view: 'scene',
    })
    assert.equal(appViewFromHistoryView('studio-chat'), 'studio')
    assert.equal(appViewFromHistoryView('home'), 'scene')
    assert.equal(appViewFromHistoryView('unknown'), 'scene')
    assert.equal(lastSessionNeedsAppId('run'), true)
    assert.equal(lastSessionNeedsAppId('draw'), false)
  })

  it('parses stored JSON and rejects garbage', () => {
    assert.equal(parseLastSession(null), null)
    assert.equal(parseLastSession({ view: 'invite' }), null)
    assert.equal(parseLastSession({ view: 'run' }), null)
    assert.deepEqual(
      parseLastSession({
        view: 'settings',
        settingsPage: 'ai',
        extra: true,
      }),
      { view: 'settings' },
    )
    persistLastSession({
      view: 'library',
      libraryDetailAppId: 'mine-1',
    })
    assert.deepEqual(readLastSession(), {
      view: 'library',
    })
    beginHostUi('settings_open')
    persistLastSession({ view: 'settings' })
    assert.deepEqual(readLastSession(), { view: 'library' })
    persistLastSession({ view: 'settings' }, { immediate: true })
    assert.deepEqual(readLastSession(), { view: 'settings' })
    endHostUi('settings_open')
    resetHostUiLane()
    persistLastSession({ view: 'library' })
    clearLastSession()
    assert.equal(readLastSession(), null)
    assert.equal(mem.has(LAST_SESSION_KEY), false)
  })

  it('skips restore when a launch override is present', () => {
    persistLastSession({ view: 'run', appId: 'keep' })
    const session = readLastSession()
    assert.deepEqual(
      resolveColdStartSession({ launchOverride: true, session }),
      null,
    )
    assert.deepEqual(
      resolveColdStartSession({ launchOverride: false, session }),
      { view: 'run', appId: 'keep' },
    )
    assert.equal(hasLaunchOverride('?open=app-9'), true)
    assert.equal(hasLaunchOverride('?share=1'), true)
    assert.equal(hasLaunchOverride('?import=x'), true)
    assert.equal(hasLaunchOverride('?display=abcd1234'), true)
    assert.equal(hasLaunchOverride('?home=1'), true)
    assert.equal(readForceHomeQuery('?home=1'), true)
    assert.equal(hasLaunchOverride(''), false)
    assert.equal(lastSessionRunStackDepth({ view: 'run', appId: 'a' }), 1)
    assert.equal(
      lastSessionRunStackDepth({
        view: 'run',
        appId: 'a',
        presentation: 'standalone',
      }),
      2,
    )
    assert.equal(lastSessionRunStackDepth({ view: 'scene' }), 0)
  })

  it('does not persist or clear last page during a shortcut launch', () => {
    persistLastSession({ view: 'settings', settingsPage: 'ai' })
    assert.equal(shouldSkipLastSessionWrite(''), false)
    markShortcutLaunchSession()
    assert.equal(isShortcutLaunchSession(), true)
    assert.equal(shouldSkipLastSessionWrite(''), true)
    persistLastSession({
      view: 'run',
      appId: 'shortcut-app',
      presentation: 'standalone',
    })
    clearLastSession()
    assert.deepEqual(readLastSession(), {
      view: 'settings',
    })
  })

  it('skips last-session writes while ?open= is still on the URL', () => {
    persistLastSession({ view: 'discover', discoverPane: 'menu' })
    assert.equal(shouldSkipLastSessionWrite('?open=desk'), true)
    const prev = globalThis.window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { search: '?open=desk' } },
    })
    try {
      persistLastSession({ view: 'run', appId: 'desk' })
      clearLastSession()
      assert.deepEqual(readLastSession(), {
        view: 'discover',
      })
    } finally {
      if (prev === undefined) {
        Reflect.deleteProperty(globalThis, 'window')
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: prev,
        })
      }
    }
  })

  it('bootLastSession reads storage unless the URL overrides', () => {
    persistLastSession({ view: 'draw' })
    const prev = globalThis.window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { search: '' } },
    })
    try {
      assert.deepEqual(bootLastSession(), { view: 'scene' })
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { location: { search: '?open=shortcut' } },
      })
      assert.equal(bootLastSession(), null)
      assert.equal(isShortcutLaunchSession(), true)
    } finally {
      if (prev === undefined) {
        Reflect.deleteProperty(globalThis, 'window')
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: prev,
        })
      }
    }
  })

  it('seeds host under restored run so back returns to scene', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') return
    replacePocketView('run', { appId: 'stale' })
    seedLastSessionHistory({ view: 'run', appId: 'desk' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      appId: 'desk',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
  })

  it('re-seeds host when the matching run is the only history entry', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') return
    replacePocketView('run', { appId: 'solo' })
    seedLastSessionHistory({ view: 'run', appId: 'solo' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      appId: 'solo',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
  })

  it('seeds host then workbench under standalone so back can peel', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') return
    seedLastSessionHistory({
      view: 'run',
      appId: 'land',
      presentation: 'standalone',
    })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      presentation: 'standalone',
      appId: 'land',
    })
    seedLastSessionHistory({
      view: 'run',
      appId: 'land',
      presentation: 'standalone',
    })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      presentation: 'standalone',
      appId: 'land',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'run',
      presentation: 'workbench',
      appId: 'land',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
  })

  it('collapses nested settings and modules to tab tops or home', () => {
    assert.deepEqual(
      collapseLastSession({
        view: 'settings',
        settingsPage: 'application-update-source',
      }),
      { view: 'settings' },
    )
    assert.deepEqual(
      parseLastSession({
        view: 'settings',
        settingsPage: 'application-update-source',
      }),
      { view: 'settings' },
    )
    assert.deepEqual(
      captureLastSession({
        view: 'discover',
        discoverPane: 'builtin',
      }),
      { view: 'discover' },
    )
    assert.deepEqual(
      captureLastSession({
        view: 'run',
        appId: 'desk',
        presentation: 'standalone',
      }),
      { view: 'run', appId: 'desk', presentation: 'standalone' },
    )
  })

  it('abandonFailedLastSession writes scene immediately', () => {
    persistLastSession({ view: 'library' })
    abandonFailedLastSession()
    assert.deepEqual(readLastSession(), { view: 'scene' })
  })

  it('same-boot bootLastSession still restores library', () => {
    persistLastSession({ view: 'library' })
    assert.deepEqual(bootLastSession(), { view: 'library' })
    assert.deepEqual(bootLastSession(), { view: 'library' })
    assert.equal(mem.has(LAST_SESSION_BOOT_ATTEMPT_KEY), true)
  })

  it('failed restore yields scene on the next document', () => {
    persistLastSession({ view: 'library' })
    assert.deepEqual(consumeBootRestoreAttempt({ view: 'library' }), {
      view: 'library',
    })
    resetBootAttemptConsideredThisLoad()
    assert.deepEqual(bootLastSession(), { view: 'scene' })
    assert.deepEqual(readLastSession(), { view: 'scene' })
  })

  it('stable paint then next document still restores library', () => {
    persistLastSession({ view: 'library' })
    assert.deepEqual(bootLastSession(), { view: 'library' })
    markLastSessionBootStable()
    resetBootAttemptConsideredThisLoad()
    assert.deepEqual(bootLastSession(), { view: 'library' })
  })

  it('marks fresh start when the installer launches, not when download starts', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const transport = readFileSync(join(here, 'appUpdate/transport.ts'), 'utf8')
    assert.match(
      transport,
      /if \(detail\.phase === 'installing'\) markFreshStartAfterUpdate\(\)/,
    )
    assert.doesNotMatch(
      transport,
      /downloadAndInstallAppUpdate[\s\S]*markFreshStartAfterUpdate/,
    )
    assert.doesNotMatch(transport, /getLocalVersion[\s\S]*markFreshStartAfterUpdate/)
  })

  it('fresh-start-after-update mark abandons lastSession and boots scene', () => {
    persistLastSession({ view: 'settings' })
    markFreshStartAfterUpdate()
    assert.equal(mem.get(FRESH_START_AFTER_UPDATE_KEY), '1')
    assert.deepEqual(bootLastSession(), { view: 'scene' })
    assert.deepEqual(readLastSession(), { view: 'scene' })
    assert.equal(mem.has(FRESH_START_AFTER_UPDATE_KEY), false)
    resetBootAttemptConsideredThisLoad()
    persistLastSession({ view: 'settings' }, { immediate: true })
    assert.deepEqual(bootLastSession(), { view: 'settings' })
  })

  it('fresh-start mark yields to ?open= and stays for the next main launch', () => {
    persistLastSession({ view: 'settings' })
    markFreshStartAfterUpdate()
    const prev = globalThis.window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { location: { search: '?open=desk' } },
    })
    try {
      assert.equal(bootLastSession(), null)
      assert.equal(mem.get(FRESH_START_AFTER_UPDATE_KEY), '1')
    } finally {
      if (prev === undefined) {
        Reflect.deleteProperty(globalThis, 'window')
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: prev,
        })
      }
    }
    resetShortcutLaunchSession()
    resetBootAttemptConsideredThisLoad()
    assert.deepEqual(bootLastSession(), { view: 'scene' })
    assert.equal(mem.has(FRESH_START_AFTER_UPDATE_KEY), false)
  })

  it('force-home query also consumes the leftover fresh-start mark', () => {
    persistLastSession({ view: 'settings' })
    markFreshStartAfterUpdate()
    const prev = globalThis.window
    const prevHistory = globalThis.history
    const historyMock = {
      state: { pocket: true, view: 'settings' },
      replaceState() {},
    }
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        location: {
          href: 'https://app.suyzoy.local/index.html?home=1',
          search: '?home=1',
        },
        history: historyMock,
      },
    })
    Object.defineProperty(globalThis, 'history', {
      configurable: true,
      value: historyMock,
    })
    try {
      assert.deepEqual(bootLastSession(), { view: 'scene' })
      assert.equal(mem.has(FRESH_START_AFTER_UPDATE_KEY), false)
    } finally {
      if (prev === undefined) {
        Reflect.deleteProperty(globalThis, 'window')
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: prev,
        })
      }
      if (prevHistory === undefined) {
        Reflect.deleteProperty(globalThis, 'history')
      } else {
        Object.defineProperty(globalThis, 'history', {
          configurable: true,
          value: prevHistory,
        })
      }
    }
  })

  it('force-home query abandons lastSession and boots scene', () => {
    persistLastSession({ view: 'run', appId: 'desk' })
    const prev = globalThis.window
    const prevHistory = globalThis.history
    let replaced = ''
    const historyMock = {
      state: { pocket: true, view: 'library' },
      replaceState(_state: unknown, _title: string, url: string) {
        replaced = url
      },
    }
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        location: {
          href: 'https://app.suyzoy.local/index.html?home=1',
          search: '?home=1',
        },
        history: historyMock,
      },
    })
    Object.defineProperty(globalThis, 'history', {
      configurable: true,
      value: historyMock,
    })
    try {
      assert.deepEqual(bootLastSession(), { view: 'scene' })
      assert.deepEqual(readLastSession(), { view: 'scene' })
      assert.equal(replaced, '/index.html')
    } finally {
      if (prev === undefined) {
        Reflect.deleteProperty(globalThis, 'window')
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: prev,
        })
      }
      if (prevHistory === undefined) {
        Reflect.deleteProperty(globalThis, 'history')
      } else {
        Object.defineProperty(globalThis, 'history', {
          configurable: true,
          value: prevHistory,
        })
      }
    }
  })

  it('seeds settings restore without a nested settingsPage', () => {
    if (typeof history === 'undefined' || typeof window === 'undefined') return
    seedLastSessionHistory({ view: 'settings' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'settings',
    })
    history.back()
    assert.deepEqual(readPocketHistoryState(), { pocket: true, view: 'scene' })
  })
})
