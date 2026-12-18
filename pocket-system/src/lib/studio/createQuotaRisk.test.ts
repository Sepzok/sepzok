import { readStudioAgentRunSource, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  CREATE_ROUND_RISK_TOKENS,
  isOfficialCreateQuota,
  readLastOfficialCreateSpend,
  recordLastOfficialCreateSpend,
  resolveCreateQuotaRemaining,
  shouldSealOfficialCreateSpend,
  spendFromCreateUsage,
} from './createQuotaRisk.ts'

function quotaSettings(aiTransport: 'pocket_proxy' | 'byok' | 'ondevice') {
  return { aiTransport, providers: [], apiKey: '' }
}

describe('create quota risk', () => {
  afterEach(() => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
  })

  it('treats only pocket_proxy as official quota', () => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
    assert.equal(isOfficialCreateQuota(quotaSettings('pocket_proxy'), true), true)
    assert.equal(isOfficialCreateQuota(quotaSettings('pocket_proxy'), false), false)
    assert.equal(isOfficialCreateQuota(quotaSettings('byok')), false)
    assert.equal(isOfficialCreateQuota(quotaSettings('ondevice')), false)
  })

  it('does not treat pocket_proxy as official quota when the compile flag is missing', () => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    assert.equal(isOfficialCreateQuota(quotaSettings('pocket_proxy'), true), false)
  })

  it('exposes the first-round risk token constant', () => {
    assert.equal(CREATE_ROUND_RISK_TOKENS, 800_000)
  })

  it('prefers a fresh account read, then cache', async () => {
    assert.equal(
      await resolveCreateQuotaRemaining({
        fetchAccount: async () => ({ quotaRemaining: 12 }),
        readCached: () => ({ quotaRemaining: 99 }),
      }),
      12,
    )
    assert.equal(
      await resolveCreateQuotaRemaining({
        fetchAccount: async () => {
          throw new Error('offline')
        },
        readCached: () => ({ quotaRemaining: 40 }),
      }),
      40,
    )
    assert.equal(
      await resolveCreateQuotaRemaining({
        fetchAccount: async () => null,
        readCached: () => null,
      }),
      null,
    )
  })
})

const spendMemory = new Map<string, string>()

function installSpendStorage() {
  const store = {
    getItem(key: string) {
      return spendMemory.has(key) ? spendMemory.get(key)! : null
    },
    setItem(key: string, value: string) {
      spendMemory.set(key, String(value))
    },
    removeItem(key: string) {
      spendMemory.delete(key)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  spendMemory.clear()
})

describe('last official create spend', () => {
  it('uses official points only; never falls back to LLM tokens', () => {
    assert.equal(
      spendFromCreateUsage({ officialPoints: 48_000, totalTokens: 12_000 }),
      48_000,
    )
    assert.equal(spendFromCreateUsage({ totalTokens: 12_000 }), null)
    assert.equal(spendFromCreateUsage({ officialPoints: 0, totalTokens: 9 }), null)
    assert.equal(spendFromCreateUsage({ officialPoints: 0, totalTokens: 0 }), null)
    assert.equal(spendFromCreateUsage(null), null)
  })

  it('persists positive spend and ignores junk', () => {
    installSpendStorage()
    assert.equal(readLastOfficialCreateSpend(), null)
    assert.equal(recordLastOfficialCreateSpend(0), null)
    assert.equal(recordLastOfficialCreateSpend(120_000), 120_000)
    assert.equal(readLastOfficialCreateSpend(), 120_000)
    assert.equal(recordLastOfficialCreateSpend(-3), 120_000)
  })

  it('seals after the first-version round, not mid-continue or ask', () => {
    assert.equal(
      shouldSealOfficialCreateSpend({
        pausedForAsk: false,
        pendingContinue: { reason: 'incomplete' },
        emptyStarter: false,
      }),
      false,
    )
    assert.equal(
      shouldSealOfficialCreateSpend({
        pausedForAsk: true,
        pendingContinue: null,
        emptyStarter: false,
      }),
      false,
    )
    assert.equal(
      shouldSealOfficialCreateSpend({
        pausedForAsk: false,
        pendingContinue: null,
        emptyStarter: true,
      }),
      false,
    )
    assert.equal(
      shouldSealOfficialCreateSpend({
        pausedForAsk: false,
        pendingContinue: null,
        emptyStarter: false,
      }),
      true,
    )
  })

})

describe('create quota pre-send gate wiring', () => {
  it('does not hold or modal after send', () => {
    const run = readStudioAgentRunSource()
    assert.doesNotMatch(run, /assessCreateRoundQuotaRisk/)
    assert.doesNotMatch(run, /shouldHoldCreateForQuotaRisk/)
    assert.doesNotMatch(run, /onCreateQuotaRisk/)
    assert.doesNotMatch(run, /quotaRiskAckRef/)
    assert.match(run, /createSpendOpenRef\.current = true/)
    assert.match(run, /recordLastOfficialCreateSpend/)
    assert.match(run, /spendFromCreateUsage/)
    assert.match(run, /shouldSealOfficialCreateSpend/)
    const sendAt = run.indexOf('const send = async')
    const sendSlice = run.slice(sendAt)
    const paintAt = sendSlice.indexOf('paintStudioUserChat(')
    const waitAt = sendSlice.indexOf('await waitAfterPaint()')
    const abortAt = sendSlice.indexOf('ideaAbortRef.current?.abort()')
    assert.ok(paintAt >= 0 && waitAt > paintAt && abortAt > waitAt)
    assert.doesNotMatch(sendSlice, /onCancel: \(\) => resolve\(false\)/)
  })

  it('shows PointsGateNotice before compose from StudioView', () => {
    const view = readStudioViewSource()
    assert.match(view, /useStudioCreatePointsGate/)
    assert.match(view, /planCreateSendGate/)
    assert.match(view, /PointsGateNotice|useStudioCreatePointsGate/)
    assert.match(view, /createSendGateBlocked/)
    assert.doesNotMatch(view, /onGoDiscover/)
    assert.doesNotMatch(view, /createQuotaRisk\?/)
    assert.doesNotMatch(view, /setCreateQuotaRisk/)
    assert.doesNotMatch(view, /onCreateQuotaRisk/)
    assert.doesNotMatch(view, /studio\.createQuota\.riskTitle/)
  })
})

