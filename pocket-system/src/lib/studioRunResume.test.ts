import { readStudioAgentRunSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classifyForegroundRun,
  homeStudioSnapshotFromLease,
  ownStudioLeaseNativeRunId,
  pendingContinueFromKilledLease,
  planNativeForegroundCatchup,
  shouldClearStudioRunLease,
  shouldHydrateHomeStudioFromLease,
} from './studioRunResume.ts'
import type { PocketApp } from '../types'

function app(partial: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app_1',
    name: 'Demo',
    description: '',
    createdAt: 1,
    updatedAt: 1,
    files: { 'index.html': '<p>hi</p>' },
    entry: 'index.html',
    messages: [{ id: 'm1', role: 'user', content: '做一个待办', createdAt: 1 }],
    ...partial,
  }
}

describe('classifyForegroundRun', () => {
  it('treats in-memory busy as survived', () => {
    assert.equal(
      classifyForegroundRun({
        busy: true,
        leaseAppId: 'app_1',
        studioAppId: 'app_1',
        hasPendingContinue: false,
      }),
      'alive',
    )
  })

  it('treats a live native run as survived', () => {
    assert.equal(
      classifyForegroundRun({
        busy: false,
        leaseAppId: 'app_1',
        studioAppId: 'app_1',
        hasPendingContinue: false,
        nativeRunAlive: true,
      }),
      'alive',
    )
  })

  it('treats leftover lease without busy as killed', () => {
    assert.equal(
      classifyForegroundRun({
        busy: false,
        leaseAppId: 'app_1',
        studioAppId: 'app_1',
        hasPendingContinue: false,
      }),
      'killed',
    )
  })

  it('does not call a run killed while it is still applying its result', () => {
    const fate = classifyForegroundRun({
      busy: false,
      leaseAppId: 'app_1',
      studioAppId: 'app_1',
      hasPendingContinue: false,
      runSettling: true,
    })
    assert.equal(fate, 'settling')
    assert.equal(shouldClearStudioRunLease(fate), false)
  })

  it('still calls another app lease foreign while this run settles', () => {
    assert.equal(
      classifyForegroundRun({
        busy: false,
        leaseAppId: 'app_other',
        studioAppId: 'app_1',
        hasPendingContinue: false,
        runSettling: true,
      }),
      'foreign-lease',
    )
  })

  it('clears leftover lease when continue is already stored', () => {
    assert.equal(
      classifyForegroundRun({
        busy: false,
        leaseAppId: 'app_1',
        studioAppId: 'app_1',
        hasPendingContinue: true,
      }),
      'stale-lease',
    )
  })

  it('leaves a lease for another app untouched', () => {
    const fate = classifyForegroundRun({
      busy: false,
      leaseAppId: 'app_other',
      studioAppId: 'app_1',
      hasPendingContinue: false,
    })
    assert.equal(fate, 'foreign-lease')
    assert.equal(shouldClearStudioRunLease(fate), false)
    assert.equal(shouldClearStudioRunLease('killed'), true)
    assert.equal(shouldClearStudioRunLease('stale-lease'), true)
    assert.equal(shouldClearStudioRunLease('alive'), false)
    assert.equal(shouldClearStudioRunLease('idle'), false)
  })

  it('is idle with no lease', () => {
    assert.equal(
      classifyForegroundRun({
        busy: false,
        leaseAppId: null,
        studioAppId: 'app_1',
        hasPendingContinue: false,
      }),
      'idle',
    )
  })
})

describe('ownStudioLeaseNativeRunId', () => {
  it('returns the native id only for this app', () => {
    assert.equal(
      ownStudioLeaseNativeRunId(
        { appId: 'app_a', nativeRunId: 'run-a' },
        'app_a',
      ),
      'run-a',
    )
    assert.equal(
      ownStudioLeaseNativeRunId(
        { appId: 'app_a', nativeRunId: 'run-a' },
        'app_b',
      ),
      undefined,
    )
    assert.equal(
      ownStudioLeaseNativeRunId({ appId: 'app_a' }, 'app_a'),
      undefined,
    )
    assert.equal(ownStudioLeaseNativeRunId(null, 'app_a'), undefined)
  })
})

describe('planNativeForegroundCatchup', () => {
  it('recovers a completed run once after the WebView lost its follower', () => {
    for (const alreadyFollowing of [true, false]) {
      assert.deepEqual(planNativeForegroundCatchup({
        nativePhase: 'done', alreadyFollowing, lastAppliedSeq: 9,
      }), { catchUp: !alreadyFollowing, startFollow: !alreadyFollowing, afterSeq: 9 })
    }
  })

  it('still catches up when already following', () => {
    const plan = planNativeForegroundCatchup({
      nativePhase: 'running',
      alreadyFollowing: true,
      lastAppliedSeq: 7,
    })
    assert.equal(plan.catchUp, true)
    assert.equal(plan.startFollow, false)
    assert.equal(plan.afterSeq, 7)
  })

  it('starts a full follow only when not already following', () => {
    const plan = planNativeForegroundCatchup({
      nativePhase: 'running',
      alreadyFollowing: false,
      lastAppliedSeq: 0,
    })
    assert.equal(plan.catchUp, true)
    assert.equal(plan.startFollow, true)
  })

  it('catches up awaiting_user without opening a second follow', () => {
    const plan = planNativeForegroundCatchup({
      nativePhase: 'awaiting_user',
      alreadyFollowing: false,
      lastAppliedSeq: 4,
    })
    assert.equal(plan.catchUp, true)
    assert.equal(plan.startFollow, false)
    assert.equal(plan.afterSeq, 4)
  })
})

describe('shouldHydrateHomeStudioFromLease', () => {
  it('parks a live lease when home has no session', () => {
    assert.equal(
      shouldHydrateHomeStudioFromLease({
        hasSession: false,
        nativePhase: 'running',
        leaseAppId: 'app_1',
      }),
      true,
    )
    const snap = homeStudioSnapshotFromLease({
      appId: 'app_1',
      appName: '音光',
      nativePhase: 'awaiting_user',
    })
    assert.equal(snap.busy, false)
    assert.equal(snap.awaitingUser, true)
  })

  it('does not invent a ghost task without a live native run', () => {
    assert.equal(
      shouldHydrateHomeStudioFromLease({
        hasSession: false,
        nativePhase: 'done',
        leaseAppId: 'app_1',
      }),
      false,
    )
    assert.equal(
      shouldHydrateHomeStudioFromLease({
        hasSession: false,
        nativePhase: 'running',
        leaseAppId: null,
      }),
      false,
    )
    assert.equal(
      shouldHydrateHomeStudioFromLease({
        hasSession: true,
        nativePhase: 'running',
        leaseAppId: 'app_1',
      }),
      false,
    )
  })
})

describe('foreground catch-up is not a thin HUD reconnect', () => {
  it('applyForeground uses the full event apply path', () => {
    const src = readStudioAgentRunSource()
    const start = src.indexOf('const applyForeground = async')
    assert.ok(start >= 0)
    const body = src.slice(start, src.indexOf('void applyForeground()'))
    assert.ok(body.includes('planNativeForegroundCatchup'))
    assert.ok(body.includes('applyStudioAgentEvent'))
    assert.ok(body.includes('subscribeStudioAgentNative'))
    assert.ok(body.includes('ownStudioLeaseNativeRunId(lease, appRef.current.id)'))
    assert.ok(body.includes('if (ownNativeId && scope.studioBackend.available)'))
    assert.equal(body.includes('if (lease?.nativeRunId && isStudioAgentNativeAvailable())'), false)
    assert.equal(body.includes('isStudioAgentNativeAvailable()'), false)
    assert.equal(body.includes('setLiveLlmPreview(event.text)'), false)
    assert.equal(
      /onEvent:\s*\(event\)\s*=>\s*\{[\s\S]*llm_live[\s\S]*setAwaitingUser\(true\)/.test(
        body,
      ),
      false,
    )
  })

  it('run completion does not wait on model bookkeeping before it ends', () => {
    const src = readStudioAgentRunSource()
    const call = src.indexOf('await completeStudioSession(')
    const done = src.indexOf('runCompletedOk = true')
    assert.ok(call > 0 && done > call)
    // The model distill + stat report call must sit inside a detached
    // `void (async () => {…})()` that is not awaited before the run ends.
    const lead = src.slice(Math.max(0, call - 400), call)
    assert.ok(lead.includes('void (async () => {'))
    assert.ok(src.slice(call, done).includes('})()'))
    assert.equal(/await\s+\(async \(\) => \{/.test(src.slice(call - 400, done)), false)
  })

  it('foreground check tells a settling run apart from a killed one', () => {
    const src = readStudioAgentRunSource()
    const start = src.indexOf('const applyForeground = async')
    const body = src.slice(start, src.indexOf('void applyForeground()'))
    assert.ok(body.includes('runSettling: busyStartedAtRef.current != null'))
    assert.ok(body.includes("fate === 'settling'"))
  })

  it('does not resume a foreign session native run from the global lease', () => {
    const src = readStudioAgentRunSource()
    assert.equal(src.includes('readStudioRunLease()?.nativeRunId'), false)
    assert.ok(src.includes('ownStudioLeaseNativeRunId(readStudioRunLease()'))
  })
})

describe('pendingContinueFromKilledLease', () => {
  it('uses lease prompt and aborted reason', () => {
    const pending = pendingContinueFromKilledLease(
      app(),
      {
        appId: 'app_1',
        startedAt: 10,
        lastUserPrompt: '改标题',
        taskBrief: '计划',
      },
      99,
    )
    assert.equal(pending.reason, 'aborted')
    assert.equal(pending.lastUserPrompt, '改标题')
    assert.equal(pending.taskBrief, '计划')
    assert.equal(pending.stoppedAt, 99)
  })

  it('falls back to last user message', () => {
    const pending = pendingContinueFromKilledLease(
      app(),
      { appId: 'app_1', startedAt: 10 },
      99,
    )
    assert.equal(pending.lastUserPrompt, '做一个待办')
  })
})
