import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { t } from '../i18n/runtime.ts'
import {
  blockedIdeaPointsSnapshot,
  ideaFailureKind,
  officialCreateIdeaTransport,
  planIdeaRequest,
} from './ideaPointsGate.ts'
import type { PointsGateSnapshot } from '../cloud/pointsGate.ts'
import {
  isCreateReplayBoundTo,
  setReplayChatFacade,
} from '../studio/replayChatRegistry.ts'
import { isReplayExemptFromCreateQuota } from '../studio/planCreateSendGate.ts'

function snap(
  state: PointsGateSnapshot['state'],
  partial?: Partial<PointsGateSnapshot>,
): PointsGateSnapshot {
  return {
    state,
    remaining: partial?.remaining ?? (state === 'ok' ? 1_000_000 : null),
    lastSpend: partial?.lastSpend ?? null,
    action: partial?.action ?? 'none',
    localReady: partial?.localReady ?? false,
  }
}

describe('planIdeaRequest', () => {
  it('blocks official transport when exhausted', () => {
    assert.equal(
      planIdeaRequest({ official: true, snapshot: snap('exhausted', { remaining: 0, action: 'getPoints' }) }),
      'blocked',
    )
  })

  it('blocks official transport when logged out', () => {
    assert.equal(
      planIdeaRequest({ official: true, snapshot: snap('loggedOut', { action: 'login' }) }),
      'blocked',
    )
  })

  it('allows own-key / local (non-official transport)', () => {
    assert.equal(
      planIdeaRequest({ official: false, snapshot: snap('exhausted', { remaining: 0 }) }),
      'go',
    )
    assert.equal(
      planIdeaRequest({ official: false, snapshot: snap('loggedOut') }),
      'go',
    )
  })

  it('allows low, unknown, and ok on official transport', () => {
    assert.equal(planIdeaRequest({ official: true, snapshot: snap('low', { remaining: 10, action: 'getPoints' }) }), 'go')
    assert.equal(planIdeaRequest({ official: true, snapshot: snap('unknown') }), 'go')
    assert.equal(planIdeaRequest({ official: true, snapshot: snap('ok', { remaining: 2_000_000 }) }), 'go')
  })
})

describe('ideaFailureKind', () => {
  it('detects account quota soft line', () => {
    const soft = t('errors.soft.officialAiUserQuota')
    assert.equal(ideaFailureKind(soft), 'quota')
    assert.equal(
      ideaFailureKind(new Error('API 错误（HTTP 402）：{"error":"quota_exceeded"}')),
      'quota',
    )
  })

  it('keeps other failures as other', () => {
    assert.equal(ideaFailureKind(new Error('Failed to fetch')), 'other')
    assert.equal(ideaFailureKind('studio.createIm.brainstormFail'), 'other')
  })
})

describe('blockedIdeaPointsSnapshot', () => {
  it('returns null when transport is not official', () => {
    const prev = officialCreateIdeaTransport()
    if (prev) return
    assert.equal(blockedIdeaPointsSnapshot(), null)
  })

  it('exempts replay app from official idea transport and returns null even at zero quota', () => {
    const replayApp = { id: 'promo-app', productRemixReplayId: 'promo-s1-rest' }
    assert.equal(officialCreateIdeaTransport(replayApp), false)
    assert.equal(blockedIdeaPointsSnapshot('create', replayApp), null)
  })

  it('does not leak app-scoped replay exemption to non-app or other-app callers', () => {
    const baseline = officialCreateIdeaTransport()
    setReplayChatFacade(
      { chatCompletions: async () => ({ status: 200, text: '{}' }) },
      true,
      { kind: 'app', appId: 'promo-app' },
    )
    try {
      assert.equal(isReplayExemptFromCreateQuota({ id: 'promo-app' }), true)
      assert.equal(officialCreateIdeaTransport({ id: 'promo-app' }), false)
      assert.equal(isReplayExemptFromCreateQuota({ id: 'other-app' }), false)
      assert.equal(isCreateReplayBoundTo(null), false)
      assert.equal(officialCreateIdeaTransport({ id: 'other-app' }), baseline)
      assert.equal(officialCreateIdeaTransport(), baseline)
    } finally {
      setReplayChatFacade(null, false)
    }
  })
})