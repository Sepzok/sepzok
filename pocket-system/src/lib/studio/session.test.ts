import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  anyStudioSessionLive,
  clearStudioSessionIf,
  countLiveStudioSessions,
  isStudioSessionLive,
  listStudioOverlayAppIds,
  listStudioSessions,
  projectLiveStudioCountAfterOpen,
  publishStudioSession,
  readStudioOverlayRevision,
  readStudioSession,
  readStudioSessionActions,
  reconcileForegroundStudioPark,
  reconcileForegroundSwitchRow,
  registerStudioSessionActions,
  resetStudioSessionForTests,
  resolveParkIfLiveElseDrop,
  resolveStudioLeavePlan,
  resolveStudioLiveLimitGate,
  shouldDropStudioSessionOnParkCancel,
  shouldConfirmStudioLiveLimitBeforeOpen,
  shouldConfirmStudioLiveLimitBeforePark,
  shouldConfirmStudioLiveLimitBeforeRun,
  shouldHoldPendingCreate,
  parkedOverlayDismissKind,
  shouldShowParkedOverlayBubble,
  shouldShowStudioParkedSession,
  sortParkedOverlaySessions,
  leadParkedOverlaySession,
  STUDIO_LIVE_PARK_SOFT_LIMIT,
  studioOverlayStatus,
  subscribeStudioSession,
  type StudioLiveSnapshot,
} from './session.ts'

function sample(
  appId: string,
  overrides: Partial<StudioLiveSnapshot> = {},
): StudioLiveSnapshot {
  return {
    appId,
    appName: appId,
    busy: false,
    awaitingUser: false,
    pendingContinue: false,
    hudPhase: null,
    softProgress: 0,
    speech: null,
    speechAsk: null,
    bubbleOpen: false,
    speechMuted: false,
    ...overrides,
  }
}

afterEach(() => {
  resetStudioSessionForTests()
})

describe('studio session snapshot', () => {
  it('stores multiple apps independently', () => {
    publishStudioSession('a', sample('a', { busy: true }))
    publishStudioSession('b', sample('b', { awaitingUser: true }))
    assert.equal(readStudioSession('a')?.busy, true)
    assert.equal(readStudioSession('b')?.awaitingUser, true)
    assert.equal(listStudioSessions().length, 2)
    clearStudioSessionIf('a')
    assert.equal(readStudioSession('a'), null)
    assert.equal(readStudioSession('b')?.appId, 'b')
  })

  it('notifies subscribers on publish and clear', async () => {
    let ticks = 0
    const stop = subscribeStudioSession(() => {
      ticks += 1
    })
    publishStudioSession('a', sample('a'))
    await Promise.resolve()
    clearStudioSessionIf('a')
    await Promise.resolve()
    assert.equal(ticks, 2)
    stop()
  })

  it('does not notify when the published snapshot is unchanged', async () => {
    let ticks = 0
    const stop = subscribeStudioSession(() => {
      ticks += 1
    })
    const row = sample('a', { busy: true })
    publishStudioSession('a', row)
    await Promise.resolve()
    publishStudioSession('a', sample('a', { busy: true }))
    await Promise.resolve()
    assert.equal(ticks, 1)
    assert.equal(readStudioOverlayRevision(), 'a:10000')
    stop()
  })

  it('detects live work across sessions', () => {
    publishStudioSession('a', sample('a', { busy: true }))
    assert.equal(anyStudioSessionLive(listStudioSessions()), true)
    assert.equal(isStudioSessionLive(readStudioSession('a')), true)
    assert.equal(isStudioSessionLive(readStudioSession('missing')), false)
  })

  it('bridges snapshot, actions, and subscribers', async () => {
    let ticks = 0
    const stop = subscribeStudioSession(() => {
      ticks += 1
    })
    publishStudioSession('a', sample('a', { awaitingUser: true, bubbleOpen: true }))
    registerStudioSessionActions('a', {
      onAnswerAsk: () => {},
    })
    await Promise.resolve()
    assert.equal(readStudioSession('a')?.awaitingUser, true)
    assert.equal(typeof readStudioSessionActions('a')?.onAnswerAsk, 'function')
    assert.ok(ticks >= 1)
    stop()
  })
})

describe('studio park / overlay', () => {
  it('lists overlay ids only for live unclosed parked work', () => {
    publishStudioSession('live', sample('live', { busy: true }))
    publishStudioSession('ask', sample('ask', { awaitingUser: true }))
    publishStudioSession(
      'muted-ask',
      sample('muted-ask', { awaitingUser: true, speechMuted: true }),
    )
    publishStudioSession('parked-idle', sample('parked-idle'))
    assert.equal(shouldShowStudioParkedSession(sample('idle')), false)
    assert.equal(
      shouldShowStudioParkedSession(sample('busy', { busy: true })),
      true,
    )
    assert.equal(
      shouldShowStudioParkedSession(sample('ask', { awaitingUser: true })),
      true,
    )
    assert.equal(
      shouldShowStudioParkedSession(
        sample('muted-ask', { awaitingUser: true, speechMuted: true }),
      ),
      false,
    )
    assert.equal(
      shouldShowStudioParkedSession(
        sample('muted-busy', { busy: true, speechMuted: true }),
      ),
      true,
    )
    assert.deepEqual(
      listStudioOverlayAppIds({
        viewIsStudio: false,
        activeAppId: 'live',
        sessions: [
          { appId: 'live', parked: false },
          { appId: 'idle', parked: false },
          { appId: 'parked-idle', parked: true },
          { appId: 'ask', parked: true },
          { appId: 'muted-ask', parked: true },
        ],
      }),
      ['live', 'ask'],
    )
    assert.deepEqual(
      listStudioOverlayAppIds({
        viewIsStudio: true,
        activeAppId: 'live',
        sessions: [{ appId: 'live', parked: false }],
      }),
      [],
    )
  })

  it('resolves leave, hold, and foreground reconcile', () => {
    assert.deepEqual(
      resolveStudioLeavePlan({
        live: true,
        isPendingCreate: false,
        isHomeApp: false,
      }),
      { park: true, target: 'back' },
    )
    assert.deepEqual(
      resolveStudioLeavePlan({
        live: false,
        isPendingCreate: false,
        isHomeApp: false,
      }),
      { park: true, target: 'back' },
    )
    assert.deepEqual(
      resolveStudioLeavePlan({
        live: false,
        isPendingCreate: true,
        isHomeApp: false,
        keepCreate: true,
      }),
      { park: true, target: 'back' },
    )
    assert.deepEqual(
      resolveStudioLeavePlan({
        live: false,
        isPendingCreate: true,
        isHomeApp: false,
        keepCreate: false,
      }),
      { park: false, target: 'back' },
    )
    assert.equal(resolveParkIfLiveElseDrop(true), 'park')
    assert.equal(resolveParkIfLiveElseDrop(false), 'drop')
    assert.equal(
      shouldHoldPendingCreate({
        parkedAppIds: ['a'],
        snapshots: [],
      }),
      true,
    )
    assert.equal(
      reconcileForegroundStudioPark({
        viewIsStudio: false,
        foregroundAppId: 'a',
        hasForegroundEntry: true,
        foregroundParked: false,
        live: true,
      }),
      'park',
    )
    assert.equal(
      reconcileForegroundStudioPark({
        viewIsStudio: false,
        foregroundAppId: 'a',
        hasForegroundEntry: true,
        foregroundParked: true,
        live: true,
      }),
      'noop',
    )
  })

  it('maps overlay status', () => {
    assert.equal(studioOverlayStatus(sample('a', { awaitingUser: true })), 'ask')
    assert.equal(studioOverlayStatus(sample('a', { busy: true })), 'busy')
    assert.equal(
      studioOverlayStatus(
        sample('a', { speech: { kind: 'reply', text: '这一轮改好了' } }),
      ),
      'reply',
    )
    assert.equal(studioOverlayStatus(sample('a', { offerUse: true })), 'reply')
  })

  it('counts live sessions and confirms before exceeding soft limit', () => {
    publishStudioSession('a', sample('a', { busy: true }))
    publishStudioSession('b', sample('b', { busy: true }))
    publishStudioSession('c', sample('c', { busy: true }))
    assert.equal(countLiveStudioSessions(['a', 'b', 'c']), 3)
    publishStudioSession('d', sample('d', { busy: true }))
    const projected = projectLiveStudioCountAfterOpen({
      sessionAppIds: ['a', 'b', 'c'],
      activeId: 'd',
      fromViewIsStudio: true,
      targetAppId: 'e',
    })
    assert.equal(projected, 4)
    const gate = shouldConfirmStudioLiveLimitBeforeOpen({
      sessionAppIds: ['a', 'b', 'c', 'd'],
      activeId: 'd',
      fromViewIsStudio: true,
      targetAppId: 'e',
    })
    assert.equal(gate.needed, true)
    assert.equal(gate.limit, STUDIO_LIVE_PARK_SOFT_LIMIT)
    assert.equal(
      shouldConfirmStudioLiveLimitBeforeOpen({
        sessionAppIds: ['a'],
        activeId: 'a',
        fromViewIsStudio: true,
        targetAppId: 'b',
      }).needed,
      false,
    )
  })

  it('confirms before park or run when live parked or total exceeds limit', () => {
    publishStudioSession('a', sample('a', { busy: true }))
    publishStudioSession('b', sample('b', { busy: true }))
    publishStudioSession('c', sample('c', { busy: true }))
    const parked = [
      { appId: 'a', parked: true },
      { appId: 'b', parked: true },
      { appId: 'c', parked: true },
      { appId: 'd', parked: false },
    ]
    publishStudioSession('d', sample('d', { busy: true }))
    const parkGate = shouldConfirmStudioLiveLimitBeforePark({
      appId: 'd',
      sessions: parked,
    })
    assert.equal(parkGate.needed, true)
    assert.equal(parkGate.projected, 4)

    publishStudioSession('e', sample('e'))
    const runGate = shouldConfirmStudioLiveLimitBeforeRun('e')
    assert.equal(runGate.needed, true)
    assert.equal(runGate.projected, 5)
  })

  it('resolves unified live limit gates by reason', () => {
    publishStudioSession('a', sample('a', { busy: true }))
    publishStudioSession('b', sample('b', { busy: true }))
    publishStudioSession('c', sample('c', { busy: true }))
    publishStudioSession('d', sample('d', { busy: true }))
    assert.equal(
      resolveStudioLiveLimitGate({
        reason: 'run',
        appId: 'e',
      }).reason,
      'run',
    )
    assert.equal(
      resolveStudioLiveLimitGate({
        reason: 'park',
        appId: 'd',
        sessions: [
          { appId: 'a', parked: true },
          { appId: 'b', parked: true },
          { appId: 'c', parked: true },
          { appId: 'd', parked: false },
        ],
      }).needed,
      true,
    )
  })

  it('parks live foreground or drops idle when switching apps', () => {
    publishStudioSession('live', sample('live', { busy: true }))
    publishStudioSession('idle', sample('idle'))
    const next: Record<string, { parked: boolean }> = {
      live: { parked: false },
      idle: { parked: false },
    }
    reconcileForegroundSwitchRow(next, 'live', 'other')
    reconcileForegroundSwitchRow(next, 'idle', 'other')
    assert.equal(next.live?.parked, true)
    assert.equal(next.idle, undefined)
  })

  it('drops on reconcile park cancel only', () => {
    assert.equal(shouldDropStudioSessionOnParkCancel('reconcile'), true)
    assert.equal(shouldDropStudioSessionOnParkCancel('explicit'), false)
  })

  it('wires parked-done 去使用 through openRun (floating overlay retired)', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const studio = readStudioViewSource()
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    assert.equal(
      existsSync(join(here, '../../components/StudioParkedOverlayHost.tsx')),
      false,
    )
    assert.match(studio, /shouldOfferParkedDoneSpeech/)
    assert.match(studio, /shouldOfferParkedUseButton/)
    assert.match(studio, /offerUse:\s*parkedUse/)
    assert.match(studio, /onUse:\s*parkedUse && onUseApp/)
    assert.match(router, /onUseApp=\{\(appId\) => \{/)
    assert.match(router, /dropSession\(appId\)/)
    assert.match(router, /openRun\(appId\)/)
    // Foreground Studio is in History and leaves through leaveStudioToRun; only
    // a parked session opens the run with a plain push.
    assert.match(router, /isForeground\) leaveStudioToRun\(appId, entry\.openedFromRun\)/)
  })

  it('keeps parked preview portal wiring without floating overlay host', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const studio = readStudioViewSource()
    assert.equal(
      existsSync(join(here, '../../components/StudioParkedOverlayHost.tsx')),
      false,
    )
    assert.match(studio, /visible=\{sessionActive \|\| overlayPreview\}/)
    assert.match(studio, /requestPreviewOverlayAttention\(app\.id, 'inspect'\)/)
    assert.match(
      studio,
      /useLayoutEffect\(\(\) => \{[\s\S]*?if \(prevId !== app\.id\) \{[\s\S]*?setOverlayPreviewRequested\(prevId, false\)[\s\S]*?setOverlayPreviewRequested\(app\.id, false\)/,
    )
    assert.doesNotMatch(
      studio,
      /if \(createDraftAppIdRef\.current !== app\.id\) \{[^}]*setOverlayPreviewRequested/,
    )
    assert.match(
      studio,
      /shouldPortalParkedPreview\(\{\s*sessionActive,\s*empty: emptyStarterPreview,\s*requested: overlayRequested,\s*\}\)/,
    )
    assert.doesNotMatch(
      studio,
      /shouldPortalParkedPreview\(\{[^}]*bubbleOpen/,
    )
    assert.doesNotMatch(studio, /openStudio\(/)
  })

  it('ranks parked overlay sessions ask then continue then busy', () => {
    const busyFirst = sample('busy', { busy: true, appName: 'Expense' })
    const askSecond = sample('ask', { awaitingUser: true, appName: 'Keys' })
    const contThird = sample('cont', { pendingContinue: true, appName: 'Journal' })
    const ordered = sortParkedOverlaySessions([busyFirst, askSecond, contThird])
    assert.deepEqual(
      ordered.map((row) => row.appId),
      ['ask', 'cont', 'busy'],
    )
    const flipped = sortParkedOverlaySessions([contThird, busyFirst, askSecond])
    assert.deepEqual(
      flipped.map((row) => row.appId),
      ['ask', 'cont', 'busy'],
    )
    assert.equal(leadParkedOverlaySession([busyFirst, askSecond])?.appId, 'ask')
    assert.equal(leadParkedOverlaySession([]), null)
  })

  it('keeps the continue bubble when two parked apps both ask to continue', () => {
    const first = sample('one', {
      pendingContinue: true,
      bubbleOpen: true,
      speech: { kind: 'continue', text: '接着改界面' },
    })
    const second = sample('two', {
      pendingContinue: true,
      bubbleOpen: true,
      speech: { kind: 'continue', text: '上一轮中断了' },
    })
    const lead = leadParkedOverlaySession([first, second])
    assert.equal(lead?.appId, 'one')
    assert.equal(shouldShowParkedOverlayBubble(lead, true), true)
    assert.equal(shouldShowParkedOverlayBubble(first, true), true)
    assert.equal(shouldShowParkedOverlayBubble(second, true), true)
    assert.equal(parkedOverlayDismissKind(first), 'continue')
    assert.equal(parkedOverlayDismissKind(second), 'continue')
    const busyLead = sample('busy', {
      busy: true,
      bubbleOpen: true,
      speech: { kind: 'status', text: '正在改列表' },
    })
    assert.equal(shouldShowParkedOverlayBubble(busyLead, true), false)
    assert.equal(shouldShowParkedOverlayBubble(busyLead, false), true)
    assert.equal(parkedOverlayDismissKind(busyLead), null)
    assert.equal(
      parkedOverlayDismissKind(sample('ask', { awaitingUser: true })),
      'ask',
    )
    assert.equal(parkedOverlayDismissKind(sample('idle')), 'idle')
  })

  it('retires floating parked overlay host (home info bar owns parked)', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    assert.equal(
      existsSync(join(here, '../../components/StudioParkedOverlayHost.tsx')),
      false,
    )
    const app = readAppSource()
    assert.doesNotMatch(app, /StudioParkedOverlayHost/)
    assert.match(app, /subscribeStudioSession/)
    assert.match(app, /readStudioOverlayRevision/)
    assert.doesNotMatch(app, /studioSessionTick/)
    assert.doesNotMatch(app, /setStudioSessionTick/)
  })
})
