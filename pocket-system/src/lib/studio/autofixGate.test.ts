import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { RuntimeErrorPayload } from '../../types.ts'
import {
  AUTOFIX_MAX_SAME_ERROR,
  AUTOFIX_MAX_TOTAL,
  NO_AUTOFIX_ATTEMPTS,
  autofixAttemptsFor,
  recordAutofixAttempt,
  runtimeErrorClusterKey,
  seriousRuntimeErrors,
  isMissingEntryBootError,
  shouldScheduleAutofix,
} from './autofixGate.ts'

const err = (
  message: string,
  extra?: Partial<RuntimeErrorPayload>,
): RuntimeErrorPayload => ({
  type: 'error',
  message,
  ...extra,
})

const ready = {
  seriousCount: 1,
  busy: false,
  awaitingUser: false,
  autofixBusy: false,
  now: 10_000,
  suppressUntil: 0,
  autofixPass: 0,
  maxAutofix: 3,
  totalAutofixPass: 0,
  maxAutofixTotal: 5,
  hasApiKey: true,
  clusterKey: 'a',
  dismissedClusterKey: '',
}

describe('seriousRuntimeErrors', () => {
  it('drops console rows and keeps runtime errors', () => {
    const rows = seriousRuntimeErrors([
      { type: 'console', message: 'log' },
      err('boom'),
      { type: 'unhandledrejection', message: 'rej' },
    ])
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.message, 'boom')
  })
})

describe('isMissingEntryBootError', () => {
  it('matches the homepage-missing boot and ignores other errors', () => {
    assert.equal(
      isMissingEntryBootError([err('应用缺少首页文件，无法预览。')]),
      true,
    )
    assert.equal(
      isMissingEntryBootError([err('Missing entry index.html; cannot preview.')]),
      true,
    )
    assert.equal(
      isMissingEntryBootError([
        err('应用缺少首页文件，无法预览。'),
        err('ReferenceError: x'),
      ]),
      false,
    )
    assert.equal(isMissingEntryBootError([]), false)
  })
})

describe('runtimeErrorClusterKey', () => {
  it('is stable across order and ignores console', () => {
    const a = runtimeErrorClusterKey(
      [err('one'), { type: 'console', message: 'log' }, err('two')],
      'app-1',
    )
    const b = runtimeErrorClusterKey([err('two'), err('one')], 'app-1')
    assert.equal(a, b)
    assert.ok(a.includes('one'))
    assert.ok(a.includes('two'))
  })

  it('differs by app id and by message', () => {
    const sameMsg = [err('boom')]
    assert.notEqual(
      runtimeErrorClusterKey(sameMsg, 'app-1'),
      runtimeErrorClusterKey(sameMsg, 'app-2'),
    )
    assert.notEqual(
      runtimeErrorClusterKey([err('a')], 'app-1'),
      runtimeErrorClusterKey([err('b')], 'app-1'),
    )
  })

  it('treats the same message as one cluster when lineno drifts', () => {
    assert.equal(
      runtimeErrorClusterKey([err('boom', { lineno: 10, source: 'a.js' })], 'app-1'),
      runtimeErrorClusterKey([err('boom', { lineno: 22, source: 'b.js' })], 'app-1'),
    )
  })
})

describe('shouldScheduleAutofix', () => {
  it('schedules when a serious cluster is idle', () => {
    assert.equal(shouldScheduleAutofix(ready), true)
  })

  it('does not reschedule the cluster the user just stopped', () => {
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'boom',
        dismissedClusterKey: 'boom',
      }),
      false,
    )
  })

  it('allows a different cluster after dismiss', () => {
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'other',
        dismissedClusterKey: 'boom',
      }),
      true,
    )
  })

  it('keeps dismiss when the cluster is empty (preview reload flush)', () => {
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        seriousCount: 0,
        clusterKey: '',
        dismissedClusterKey: 'boom',
      }),
      false,
    )
  })

  it('blocks while busy, awaiting, already fixing, suppressed, at max, or no key', () => {
    assert.equal(shouldScheduleAutofix({ ...ready, busy: true }), false)
    assert.equal(shouldScheduleAutofix({ ...ready, awaitingUser: true }), false)
    assert.equal(shouldScheduleAutofix({ ...ready, autofixBusy: true }), false)
    assert.equal(
      shouldScheduleAutofix({ ...ready, suppressUntil: 11_000 }),
      false,
    )
    assert.equal(shouldScheduleAutofix({ ...ready, autofixPass: 3 }), false)
    assert.equal(
      shouldScheduleAutofix({ ...ready, totalAutofixPass: 5 }),
      false,
    )
    assert.equal(shouldScheduleAutofix({ ...ready, hasApiKey: false }), false)
  })

  it('blocks empty-starter sandbox noise so create plan is not burned', () => {
    assert.equal(shouldScheduleAutofix({ ...ready, emptyStarter: true }), false)
    assert.equal(shouldScheduleAutofix({ ...ready, bodiesMissing: true }), false)
    assert.equal(
      shouldScheduleAutofix({ ...ready, bodiesMissing: false }),
      true,
    )
    assert.equal(
      shouldScheduleAutofix({ ...ready, emptyStarter: false }),
      true,
    )
  })

  it('blocks create-replay so scripted 做同款 does not burn autofix turns', () => {
    assert.equal(
      shouldScheduleAutofix({ ...ready, createReplayActive: true }),
      false,
    )
    assert.equal(
      shouldScheduleAutofix({ ...ready, createReplayActive: false }),
      true,
    )
  })

  it('blocks when the session total is reached even if the cluster is new', () => {
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'brand-new',
        autofixPass: 0,
        totalAutofixPass: AUTOFIX_MAX_TOTAL,
        maxAutofixTotal: AUTOFIX_MAX_TOTAL,
      }),
      false,
    )
  })
})

describe('same-error attempt counting', () => {
  it('counts only the cluster being repaired and resets on a different error', () => {
    let a = recordAutofixAttempt(NO_AUTOFIX_ATTEMPTS, 'one')
    a = recordAutofixAttempt(a, 'one')
    assert.equal(autofixAttemptsFor(a, 'one'), 2)
    assert.equal(autofixAttemptsFor(a, 'two'), 0)
    assert.equal(a.total, 2)
    a = recordAutofixAttempt(a, 'two')
    assert.equal(autofixAttemptsFor(a, 'two'), 1)
    assert.equal(autofixAttemptsFor(a, 'one'), 0)
    assert.equal(a.total, 3)
  })

  it('a stuck same error is cut off; a chain of distinct errors hits the total', () => {
    let a = NO_AUTOFIX_ATTEMPTS
    for (let i = 0; i < AUTOFIX_MAX_TOTAL; i++) {
      const key = `distinct-${i}`
      assert.equal(
        shouldScheduleAutofix({
          ...ready,
          clusterKey: key,
          autofixPass: autofixAttemptsFor(a, key),
          maxAutofix: AUTOFIX_MAX_SAME_ERROR,
          totalAutofixPass: a.total,
          maxAutofixTotal: AUTOFIX_MAX_TOTAL,
        }),
        true,
        `should allow attempt ${i + 1}`,
      )
      a = recordAutofixAttempt(a, key)
    }
    assert.equal(a.total, AUTOFIX_MAX_TOTAL)
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'after-cap',
        autofixPass: 0,
        maxAutofix: AUTOFIX_MAX_SAME_ERROR,
        totalAutofixPass: a.total,
        maxAutofixTotal: AUTOFIX_MAX_TOTAL,
      }),
      false,
    )

    let stuck = NO_AUTOFIX_ATTEMPTS
    for (let i = 0; i < AUTOFIX_MAX_SAME_ERROR; i++) {
      stuck = recordAutofixAttempt(stuck, 'stuck')
    }
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'stuck',
        autofixPass: autofixAttemptsFor(stuck, 'stuck'),
        maxAutofix: AUTOFIX_MAX_SAME_ERROR,
        totalAutofixPass: stuck.total,
        maxAutofixTotal: AUTOFIX_MAX_TOTAL,
      }),
      false,
    )
  })

  it('an empty cluster has no attempts', () => {
    assert.equal(
      autofixAttemptsFor(recordAutofixAttempt(NO_AUTOFIX_ATTEMPTS, ''), ''),
      0,
    )
  })

  it('total keeps rising across successful-looking cluster changes', () => {
    let a = NO_AUTOFIX_ATTEMPTS
    for (let i = 0; i < AUTOFIX_MAX_TOTAL - 1; i++) {
      a = recordAutofixAttempt(a, `wave-${i}`)
    }
    assert.equal(a.total, AUTOFIX_MAX_TOTAL - 1)
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'last',
        autofixPass: 0,
        totalAutofixPass: a.total,
        maxAutofixTotal: AUTOFIX_MAX_TOTAL,
      }),
      true,
    )
    a = recordAutofixAttempt(a, 'last')
    assert.equal(a.total, AUTOFIX_MAX_TOTAL)
    assert.equal(
      shouldScheduleAutofix({
        ...ready,
        clusterKey: 'overflow',
        autofixPass: 0,
        totalAutofixPass: a.total,
        maxAutofixTotal: AUTOFIX_MAX_TOTAL,
      }),
      false,
    )
  })
})
