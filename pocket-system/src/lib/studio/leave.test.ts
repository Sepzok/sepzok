import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types'
import {
  __resetShellDebugRingForTests,
  getShellDebugRing,
} from '../diagnostics/shellDebug.ts'
import {
  createPreviewMode,
  resetCreatePreviewModeForTests,
  setCreatePreviewMode,
} from './createPreviewStack.ts'
import { leaveStudioForeground } from './leave.ts'
import {
  publishStudioSession,
  reconcileForegroundStudioPark,
  resetStudioSessionForTests,
  type StudioLiveSnapshot,
} from './session.ts'

function sampleApp(partial?: Partial<PocketApp>): PocketApp {
  return {
    id: 'app-1',
    name: 'Test',
    description: '',
    files: { 'index.html': '<!doctype html>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
    ...partial,
  }
}

function liveSnapshot(appId: string): StudioLiveSnapshot {
  return {
    appId,
    appName: appId,
    busy: true,
    awaitingUser: false,
    pendingContinue: false,
    hudPhase: null,
    softProgress: 0,
    speech: null,
    speechAsk: null,
    bubbleOpen: false,
    speechMuted: false,
  }
}

function trackLeave(calls: string[]) {
  return {
    applyPark: (id: string) => {
      calls.push(`apply:${id}`)
    },
    goHome: () => {
      calls.push('home')
    },
    leaveStudioToBack: () => {
      calls.push('back')
    },
    leaveStudioToRun: (id: string, fromRun: boolean) => {
      calls.push(`run:${id}:${fromRun}`)
    },
  }
}

afterEach(() => {
  resetStudioSessionForTests()
  resetCreatePreviewModeForTests()
  __resetShellDebugRingForTests()
})

describe('leaveStudioForeground', () => {
  it('returns cancelled when explicit park is declined', async () => {
    publishStudioSession('app-1', liveSnapshot('app-1'))
    let navigated = false
    const result = await leaveStudioForeground({
      app: sampleApp(),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async () => false,
      applyPark: () => {
        navigated = true
      },
      dropSession: () => {},
      goHome: () => {
        navigated = true
      },
      leaveStudioToBack: () => {
        navigated = true
      },
      leaveStudioToRun: () => {
        navigated = true
      },
    })
    assert.equal(result, 'cancelled')
    assert.equal(navigated, false)
  })

  it('parks live session then peels back for committed apps', async () => {
    publishStudioSession('app-1', liveSnapshot('app-1'))
    const calls: string[] = []
    const result = await leaveStudioForeground({
      app: sampleApp(),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async (id) => {
        calls.push(`park:${id}`)
        return true
      },
      dropSession: (id) => {
        calls.push(`drop:${id}`)
      },
      ...trackLeave(calls),
    })
    assert.equal(result, 'left')
    // Confirm → navigate → applyPark (list paints before parked setState).
    assert.deepEqual(calls, ['park:app-1', 'back', 'apply:app-1'])
  })

  it('parks idle committed apps so leave does not unmount Studio', async () => {
    const calls: string[] = []
    const result = await leaveStudioForeground({
      app: sampleApp({ id: 'idle-1' }),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async (id) => {
        calls.push(`park:${id}`)
        return true
      },
      dropSession: (id) => {
        calls.push(`drop:${id}`)
      },
      ...trackLeave(calls),
    })
    assert.equal(result, 'left')
    assert.deepEqual(calls, ['park:idle-1', 'back', 'apply:idle-1'])
  })

  it('sync park confirm navigates before the function returns a Promise', async () => {
    const calls: string[] = []
    let navigatedBeforeAwait = false
    const pending = leaveStudioForeground({
      app: sampleApp({ id: 'sync-park-1' }),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: (id) => {
        calls.push(`park:${id}`)
        return true
      },
      dropSession: (id) => {
        calls.push(`drop:${id}`)
      },
      ...trackLeave(calls),
      leaveStudioToBack: () => {
        calls.push('back')
        navigatedBeforeAwait = calls.includes('park:sync-park-1')
      },
    })
    assert.equal(navigatedBeforeAwait, true)
    assert.deepEqual(calls, ['park:sync-park-1', 'back', 'apply:sync-park-1'])
    assert.equal(await pending, 'left')
  })

  it('keeps a discussed pending create and peels back', async () => {
    const calls: string[] = []
    const result = await leaveStudioForeground({
      app: sampleApp({
        id: 'pending-1',
        createPending: true,
        messages: [
          {
            id: 'u',
            role: 'user',
            content: '财经 · 收支',
            createdAt: 1,
            kind: 'category',
          },
        ],
      }),
      pendingCreateId: 'pending-1',
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async (id) => {
        calls.push(`park:${id}`)
        return true
      },
      dropSession: (id) => {
        calls.push(`drop:${id}`)
      },
      onDiscardPendingCreate: () => {
        calls.push('discard')
      },
      ...trackLeave(calls),
    })
    assert.equal(result, 'left')
    assert.deepEqual(calls, ['park:pending-1', 'back', 'apply:pending-1'])
  })

  it('sends a disk createPending discussion back after process death', async () => {
    const calls: string[] = []
    const result = await leaveStudioForeground({
      app: sampleApp({
        id: 'talk-1',
        createPending: true,
        messages: [
          {
            id: 'u',
            role: 'user',
            content: '财经 · 收支',
            createdAt: 1,
            kind: 'category',
          },
        ],
      }),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async (id) => {
        calls.push(`park:${id}`)
        return true
      },
      dropSession: (id) => {
        calls.push(`drop:${id}`)
      },
      onDiscardPendingCreate: () => {
        calls.push('discard')
      },
      ...trackLeave(calls),
    })
    assert.equal(result, 'left')
    assert.deepEqual(calls, ['park:talk-1', 'back', 'apply:talk-1'])
  })

  it('drops idle session and peels back for pending create', async () => {
    const calls: string[] = []
    const result = await leaveStudioForeground({
      app: sampleApp({ id: 'pending-1' }),
      pendingCreateId: 'pending-1',
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async () => true,
      dropSession: (id) => {
        calls.push(`drop:${id}`)
      },
      onDiscardPendingCreate: () => {
        calls.push('discard')
      },
      ...trackLeave(calls),
    })
    assert.equal(result, 'left')
    // Navigate first; tear-down may be sync when rAF is missing/immediate.
    assert.equal(calls[0], 'back')
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame !== 'function') {
        resolve()
        return
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => resolve())
      })
    })
    assert.deepEqual(calls, ['back', 'drop:pending-1', 'discard'])
  })

  it('does not open RunView when leaving a create conversation', async () => {
    const calls: string[] = []
    await leaveStudioForeground({
      app: sampleApp({ id: 'app-1' }),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      isNewlyCreated: true,
      via: 'button',
      confirmParkIfNeeded: async () => true,
      dropSession: () => {
        calls.push('drop')
      },
      ...trackLeave(calls),
    })
    assert.ok(calls.includes('back'), 'create conversation leave peels History')
    assert.ok(!calls.some((row) => row.startsWith('run:')), 'must not open RunView')
    assert.ok(!calls.includes('home'), 'must not force Home over the previous page')
  })

  it('system back from a create conversation also peels back', async () => {
    for (const live of [false, true]) {
      if (live) publishStudioSession('app-1', liveSnapshot('app-1'))
      else resetStudioSessionForTests()
      const calls: string[] = []
      const result = await leaveStudioForeground({
        app: sampleApp({ id: 'app-1' }),
        pendingCreateId: null,
        committingCreateId: null,
        openedFromRun: false,
        isNewlyCreated: true,
        via: 'system-back',
        confirmParkIfNeeded: async () => true,
        dropSession: () => {
          calls.push('drop')
        },
        ...trackLeave(calls),
      })
      assert.equal(result, 'left')
      assert.ok(calls.includes('back'), `live=${live} should peel back`)
      assert.ok(
        !calls.some((row) => row.startsWith('run:')),
        `live=${live} must not open the app`,
      )
    }
  })

  it('clears fullscreen preview before peeling back', async () => {
    setCreatePreviewMode('fullscreen')
    await leaveStudioForeground({
      app: sampleApp({ id: 'app-1' }),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async () => true,
      applyPark: () => {},
      dropSession: () => {},
      goHome: () => {},
      leaveStudioToBack: () => {},
      leaveStudioToRun: () => {
        throw new Error('must not open RunView')
      },
    })
    assert.equal(createPreviewMode(), 'off')
  })

  it('keeps preview storage when parking a live create', async () => {
    publishStudioSession('app-1', liveSnapshot('app-1'))
    setCreatePreviewMode('im')
    await leaveStudioForeground({
      app: sampleApp({ id: 'app-1', createPending: true }),
      pendingCreateId: 'app-1',
      committingCreateId: null,
      openedFromRun: false,
      confirmParkIfNeeded: async () => true,
      applyPark: () => {},
      dropSession: () => {
        throw new Error('must park, not drop')
      },
      goHome: () => {},
      leaveStudioToBack: () => {},
      leaveStudioToRun: () => {
        throw new Error('must not open RunView')
      },
    })
    assert.equal(createPreviewMode(), 'im')
  })

  it('records studio_leave plan and destination breadcrumbs', async () => {
    __resetShellDebugRingForTests()
    await leaveStudioForeground({
      app: sampleApp({ id: 'app-1' }),
      pendingCreateId: null,
      committingCreateId: null,
      openedFromRun: false,
      isNewlyCreated: true,
      via: 'system-back',
      confirmParkIfNeeded: async () => true,
      applyPark: () => {},
      dropSession: () => {},
      goHome: () => {},
      leaveStudioToBack: () => {},
      leaveStudioToRun: () => {},
    })
    const rows = getShellDebugRing().filter((row) => row.phase === 'studio_leave')
    assert.equal(rows[0]?.data?.step, 'plan')
    assert.equal(rows[0]?.data?.via, 'system-back')
    assert.equal(rows[0]?.data?.target, 'back')
    assert.equal(rows.at(-1)?.data?.step, 'navigated')
    assert.equal(rows.at(-1)?.data?.dest, 'back')
  })

  it('still reconciles live sessions after tab leave while activeId matches', () => {
    publishStudioSession('app-1', liveSnapshot('app-1'))
    assert.equal(
      reconcileForegroundStudioPark({
        viewIsStudio: false,
        foregroundAppId: 'app-1',
        hasForegroundEntry: true,
        foregroundParked: false,
        live: true,
      }),
      'park',
    )
    assert.equal(
      reconcileForegroundStudioPark({
        viewIsStudio: false,
        foregroundAppId: 'app-1',
        hasForegroundEntry: true,
        foregroundParked: true,
        live: true,
      }),
      'noop',
    )
  })
})
