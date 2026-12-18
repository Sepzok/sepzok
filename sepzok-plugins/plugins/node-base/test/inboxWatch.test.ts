import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  dueInboxItems,
  inboxWatchGate,
  shouldArmInboxWatch,
  shouldCoalesceHostRemind,
  shouldIdleAfterInboxTick,
  signedInPairInboxBackends,
} from '../web/inboxWatch.ts'

describe('pair inbox watch', () => {
  it('only reminds closed shops with due unread mail', () => {
    const due = dueInboxItems([
      {
        fnId: 'fn_a',
        name: '店',
        appId: 'svc',
        serviceAppId: 'svc',
        pairId: 'p',
        unread: 2,
        online: false,
        notifyDue: true,
      },
      {
        fnId: 'fn_b',
        name: '开着',
        appId: 'svc2',
        serviceAppId: 'svc2',
        pairId: 'p2',
        unread: 3,
        online: true,
        notifyDue: false,
      },
    ])
    assert.equal(due.length, 1)
    assert.equal(due[0].fnId, 'fn_a')
  })

  it('coalesces host reminds within ten minutes', () => {
    assert.equal(shouldCoalesceHostRemind(0, 1_000), false)
    assert.equal(shouldCoalesceHostRemind(1_000, 1_000 + 60_000), true)
    assert.equal(shouldCoalesceHostRemind(1_000, 1_000 + 10 * 60_000), false)
  })

  it('waits for the cloud API instead of idling', () => {
    assert.equal(
      inboxWatchGate({
        enabled: true,
        cloudEnabled: true,
        apiReady: false,
        signedIn: false,
      }),
      'wait',
    )
    assert.equal(
      inboxWatchGate({
        enabled: false,
        cloudEnabled: true,
        apiReady: false,
        signedIn: false,
      }),
      'off',
    )
  })

  it('arms only when enabled, online, and signed in', () => {
    assert.equal(
      shouldArmInboxWatch({ enabled: true, cloudEnabled: true, signedIn: true }),
      true,
    )
    assert.equal(
      shouldArmInboxWatch({ enabled: false, cloudEnabled: true, signedIn: true }),
      false,
    )
    assert.equal(
      shouldArmInboxWatch({ enabled: true, cloudEnabled: false, signedIn: true }),
      false,
    )
    assert.equal(
      shouldArmInboxWatch({ enabled: true, cloudEnabled: true, signedIn: false }),
      false,
    )
  })

  it('keeps polling when pair shops exist even if none are due', () => {
    assert.equal(shouldIdleAfterInboxTick({ failed: false, hasPairFns: true }), false)
  })

  it('does not poll official backends for pair digest', () => {
    const backends = signedInPairInboxBackends({
      listBackends: () => [
        {
          id: 'cloud-official',
          label: '官方',
          kind: 'official',
          signedIn: true,
        },
        {
          id: 'cloud-selfhost:home',
          label: '自建',
          kind: 'selfhost',
          signedIn: true,
        },
        {
          id: 'cloud-selfhost:off',
          label: '未登录',
          kind: 'selfhost',
          signedIn: false,
        },
      ],
    } as never)
    assert.deepEqual(
      backends.map((row) => row.id),
      ['cloud-selfhost:home'],
    )
  })

  it('idles only after every backend succeeds with no pair shops', () => {
    assert.equal(shouldIdleAfterInboxTick({ failed: false, hasPairFns: false }), true)
    assert.equal(shouldIdleAfterInboxTick({ failed: true, hasPairFns: false }), false)
    assert.equal(shouldIdleAfterInboxTick({ failed: true, hasPairFns: true }), false)
  })
})
