import assert from 'node:assert/strict'
import { before, beforeEach, describe, it } from 'node:test'
import {
  CREATE_PLAN_AUTO_START_WAIT_MS,
  createPlanAutoStartWaitSecondsRemaining,
  isCreatePlanAutoStartWaitComplete,
  loadCreatePlanAutoMakePref,
  resolveCreatePlanFootChrome,
  saveCreatePlanAutoMakePref,
  shouldAutoStartCreatePlan,
  shouldContinueMakingAfterPlanUsable,
  shouldFlushQueuedCreatePlanMake,
  shouldRescueCreatePlanLayout,
  shouldResendCreatePlanMake,
  shouldSendCreatePlanMakeFollowUp,
  shouldOfferCreatePlanAutoMakeAsk,
  shouldShowCreatePlanManualStart,
  shouldSuppressCreatePlanFootChrome,
} from './createPlanAutoMake.ts'

const memory = new Map<string, string>()

before(() => {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
  })
})

describe('createPlanAutoMake', () => {
  beforeEach(() => {
    memory.clear()
  })

  it('counts down auto-start wait and resolves wait foot chrome', () => {
    const t0 = 1_700_000_000_000
    assert.equal(CREATE_PLAN_AUTO_START_WAIT_MS, 3000)
    assert.equal(
      createPlanAutoStartWaitSecondsRemaining(t0, t0 + 500),
      3,
    )
    assert.equal(
      createPlanAutoStartWaitSecondsRemaining(t0, t0 + 2500),
      1,
    )
    assert.equal(
      createPlanAutoStartWaitSecondsRemaining(t0, t0 + CREATE_PLAN_AUTO_START_WAIT_MS),
      0,
    )
    assert.equal(isCreatePlanAutoStartWaitComplete(t0, t0 + 2999), false)
    assert.equal(
      isCreatePlanAutoStartWaitComplete(t0, t0 + CREATE_PLAN_AUTO_START_WAIT_MS),
      true,
    )
    const ready = {
      usable: true,
      confirmed: false,
      executing: false,
      revision: 1,
      mode: 'auto' as const,
    }
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        autoStartWaitStartedAtMs: Date.now(),
      }),
      'wait',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        autoStartWaitStartedAtMs:
          Date.now() - CREATE_PLAN_AUTO_START_WAIT_MS - 1,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        autoStartWaitStartedAtMs: t0,
        mode: 'manual',
      }),
      'manual',
    )
  })

  it('defaults to auto, keeps stored ask and manual choices', () => {
    assert.equal(loadCreatePlanAutoMakePref().mode, 'auto')
    const ready = {
      usable: true,
      confirmed: false,
      executing: false,
      revision: 1,
    }
    assert.equal(shouldOfferCreatePlanAutoMakeAsk(ready), false)
    assert.equal(shouldAutoStartCreatePlan(ready), true)
    assert.equal(shouldShowCreatePlanManualStart(ready), false)
    assert.equal(resolveCreatePlanFootChrome(ready), 'none')

    saveCreatePlanAutoMakePref('ask')
    assert.equal(loadCreatePlanAutoMakePref().mode, 'ask')
    assert.equal(shouldOfferCreatePlanAutoMakeAsk(ready), true)
    assert.equal(shouldAutoStartCreatePlan(ready), false)

    saveCreatePlanAutoMakePref('manual')
    assert.equal(shouldAutoStartCreatePlan(ready), false)
    assert.equal(shouldShowCreatePlanManualStart(ready), true)
  })

  it('keeps 开始做 after the ask bar is dismissed on the same revision', () => {
    const base = {
      usable: true,
      confirmed: false,
      executing: false,
      revision: 3,
      mode: 'ask' as const,
    }
    assert.equal(
      shouldShowCreatePlanManualStart({
        ...base,
        dismissedRevision: 3,
      }),
      true,
    )
    assert.equal(
      shouldOfferCreatePlanAutoMakeAsk({
        ...base,
        dismissedRevision: 3,
      }),
      false,
    )
    assert.equal(
      shouldShowCreatePlanManualStart({
        ...base,
        revision: 4,
        dismissedRevision: 3,
      }),
      false,
    )
    assert.equal(
      shouldOfferCreatePlanAutoMakeAsk({
        ...base,
        revision: 4,
        dismissedRevision: 3,
      }),
      true,
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...base,
        dismissedRevision: 3,
      }),
      'manual',
    )
  })

  it('does not start when confirmed or executing', () => {
    assert.equal(
      shouldAutoStartCreatePlan({
        usable: true,
        confirmed: true,
        executing: false,
        mode: 'auto',
      }),
      false,
    )
    assert.equal(
      shouldAutoStartCreatePlan({
        usable: true,
        confirmed: false,
        executing: true,
        mode: 'auto',
      }),
      false,
    )
  })

  it('continues making after a thin execute writes a usable plan', () => {
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: true,
        executing: true,
        emptyStarter: true,
      }),
      true,
    )
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: true,
        executing: true,
        emptyStarter: false,
      }),
      false,
    )
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: false,
        executing: true,
        emptyStarter: true,
      }),
      false,
    )
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: true,
        executing: false,
        emptyStarter: true,
      }),
      false,
    )
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: true,
        executing: false,
        emptyStarter: true,
        awaitingPlanThenMake: true,
        mode: 'ask',
      }),
      false,
    )
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: true,
        executing: false,
        emptyStarter: true,
        awaitingPlanThenMake: true,
        mode: 'manual',
      }),
      true,
    )
    assert.equal(
      shouldContinueMakingAfterPlanUsable({
        usable: true,
        executing: false,
        emptyStarter: true,
        confirmed: true,
      }),
      true,
    )
  })

  it('hides plan foot chrome while busy, paused, or production is in flight', () => {
    const ready = {
      usable: true,
      confirmed: false,
      executing: false,
      revision: 1,
      emptyStarter: true,
    }
    assert.equal(
      resolveCreatePlanFootChrome({ ...ready, mode: 'manual', busy: true }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({ ...ready, mode: 'ask', busy: true }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'auto',
        autoStartWaitStartedAtMs: Date.now(),
        busy: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({ ...ready, mode: 'manual', paused: true }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'ask',
        executing: true,
        emptyStarter: true,
        busy: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'ask',
        executing: true,
        emptyStarter: true,
        busy: false,
      }),
      'manual',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'manual',
        confirmed: true,
        emptyStarter: true,
        busy: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'manual',
        executing: true,
        emptyStarter: false,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'manual',
        workStatus: 'making',
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'auto',
        autoStartHeld: true,
        busy: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'auto',
        autoStartHeld: true,
        busy: false,
      }),
      'manual',
    )
    assert.equal(shouldShowCreatePlanManualStart({ ...ready, mode: 'manual' }), true)
    assert.equal(
      shouldShowCreatePlanManualStart({
        ...ready,
        mode: 'manual',
        busy: true,
      }),
      false,
    )
    assert.equal(
      shouldOfferCreatePlanAutoMakeAsk({ ...ready, mode: 'ask', busy: true }),
      false,
    )
    assert.equal(
      shouldSuppressCreatePlanFootChrome({
        usable: true,
        confirmed: false,
        executing: true,
        emptyStarter: false,
        busy: false,
      }),
      true,
    )
    assert.equal(
      shouldSuppressCreatePlanFootChrome({
        usable: true,
        confirmed: true,
        executing: false,
        emptyStarter: false,
        busy: false,
      }),
      true,
    )
  })

  it('resolves plan foot chrome: ask / manual / none matrix', () => {
    const ready = {
      usable: true,
      confirmed: false,
      executing: false,
      revision: 1,
    }
    assert.equal(
      resolveCreatePlanFootChrome({ ...ready, mode: 'ask' }),
      'ask',
    )
    assert.equal(
      resolveCreatePlanFootChrome({ ...ready, mode: 'auto' }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'auto',
        autoStartHeld: true,
      }),
      'manual',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'auto',
        autoStartHeld: true,
        executing: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'auto',
        autoStartHeld: true,
        confirmed: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({ ...ready, mode: 'manual' }),
      'manual',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'ask',
        dismissedRevision: 1,
      }),
      'manual',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'ask',
        executing: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'ask',
        executing: true,
        emptyStarter: true,
      }),
      'manual',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'ask',
        executing: true,
        emptyStarter: false,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'manual',
        confirmed: true,
      }),
      'none',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        ...ready,
        mode: 'manual',
        confirmed: true,
        emptyStarter: true,
      }),
      'manual',
    )
    assert.equal(
      resolveCreatePlanFootChrome({
        usable: false,
        confirmed: false,
        executing: false,
        mode: 'ask',
      }),
      'none',
    )
  })

  it('sends the layout follow-up once per revision and not while busy', () => {
    const ready = {
      usable: true,
      executing: true,
      emptyStarter: true,
      revision: 4,
    }
    assert.equal(shouldSendCreatePlanMakeFollowUp(ready), true)
    assert.equal(
      shouldSendCreatePlanMakeFollowUp({ ...ready, busy: true }),
      false,
    )
    assert.equal(
      shouldSendCreatePlanMakeFollowUp({ ...ready, paused: true }),
      false,
    )
    assert.equal(
      shouldSendCreatePlanMakeFollowUp({ ...ready, sentRevision: 4 }),
      false,
    )
    assert.equal(
      shouldSendCreatePlanMakeFollowUp({ ...ready, sentRevision: 3 }),
      true,
    )
    assert.equal(
      shouldSendCreatePlanMakeFollowUp({
        usable: true,
        executing: false,
        confirmed: true,
        emptyStarter: true,
        revision: 4,
      }),
      true,
    )
  })

  it('resends the same make while still the blank starter', () => {
    assert.equal(
      shouldResendCreatePlanMake({
        phase: 'making',
        alreadyConfirmed: true,
        pendingSubmit: false,
        followUpDue: false,
      }),
      true,
    )
    assert.equal(
      shouldResendCreatePlanMake({
        phase: 'making',
        alreadyConfirmed: true,
        pendingSubmit: false,
        followUpDue: true,
      }),
      false,
    )
    assert.equal(
      shouldResendCreatePlanMake({
        phase: 'built',
        alreadyConfirmed: true,
        pendingSubmit: false,
        followUpDue: false,
      }),
      false,
    )
    assert.equal(
      shouldFlushQueuedCreatePlanMake({
        followUpDue: false,
        phase: 'making',
        sentRevision: 4,
        revision: 4,
      }),
      true,
    )
    assert.equal(
      shouldFlushQueuedCreatePlanMake({
        followUpDue: false,
        phase: 'built',
        sentRevision: 4,
        revision: 4,
      }),
      false,
    )
    assert.equal(
      shouldRescueCreatePlanLayout({
        emptyStarter: true,
        usable: true,
        executing: true,
        confirmed: true,
        awaitingPlanThenMake: false,
        mode: 'ask',
        rescuedRevision: null,
        revision: 2,
      }),
      true,
    )
    assert.equal(
      shouldRescueCreatePlanLayout({
        emptyStarter: true,
        usable: true,
        executing: false,
        confirmed: true,
        awaitingPlanThenMake: true,
        mode: 'ask',
        rescuedRevision: null,
        revision: 2,
      }),
      false,
    )
    assert.equal(
      shouldRescueCreatePlanLayout({
        emptyStarter: true,
        usable: true,
        executing: true,
        confirmed: true,
        awaitingPlanThenMake: false,
        mode: 'ask',
        rescuedRevision: 2,
        revision: 2,
      }),
      false,
    )
  })
})
