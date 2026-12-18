import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  deriveTopUpPanel,
  isCurrentTopUpPlan,
  RENEW_HINT_WINDOW_MS,
  topUpSectionOrder,
  type RewardedAdStatus,
  type TopUpPanelInput,
} from './topUpPanel.ts'

const DAY = 24 * 60 * 60 * 1000
const NOW = 1_800_000_000_000

const PLANS = [{ id: 'starter', monthlyPoints: 20_000_000, hosted: false }]

function adStatus(over: Partial<RewardedAdStatus> = {}): RewardedAdStatus {
  return {
    configured: true,
    rewardTokens: 100_000,
    dailyCap: 8,
    grantedToday: 3,
    remainingToday: 5,
    nextAvailableAt: null,
    referenceCreatePoints: 700_000,
    ...over,
  }
}

function input(over: Partial<TopUpPanelInput> = {}): TopUpPanelInput {
  return {
    adStatus: adStatus(),
    plans: PLANS,
    offersPrimary: 'ads',
    loggedIn: true,
    subscribeAvailable: true,
    account: { quotaRemaining: 1234, plan: 'free', planExpiresAt: null },
    lastSpend: null,
    now: NOW,
    ...over,
  }
}

test('logged out asks for login and shows no card', () => {
  const p = deriveTopUpPanel(input({ loggedIn: false }))
  assert.equal(p.loginRequired, true)
  assert.equal(p.ads, null)
  assert.equal(p.subscribe, null)
})

test('when both cards show and subscribe is not promoted, offers primary leads', () => {
  const p = deriveTopUpPanel(input({ offersPrimary: 'ads' }))
  assert.equal(p.primary, 'ads')
  assert.equal(p.subscribe?.promoted, false)
})

test('cloud primary subscribe still leads when subscribe is not locally promoted', () => {
  const p = deriveTopUpPanel(input({ offersPrimary: 'subscribe' }))
  assert.equal(p.subscribe?.promoted, false)
  assert.equal(p.primary, 'subscribe')
  assert.deepEqual(topUpSectionOrder(p.primary), ['subscribe', 'ads'])
})

test('daily cap used up promotes subscribe and marks ads full', () => {
  const p = deriveTopUpPanel(
    input({ adStatus: adStatus({ grantedToday: 8, remainingToday: 0 }) }),
  )
  assert.equal(p.ads?.dailyFull, true)
  assert.equal(p.subscribe?.promoted, true)
  assert.equal(p.primary, 'subscribe')
})

test('section order follows panel.primary, not a fixed video-first list', () => {
  const domestic = deriveTopUpPanel(input({ offersPrimary: 'ads' }))
  assert.deepEqual(topUpSectionOrder(domestic.primary), ['ads', 'subscribe'])
  const capped = deriveTopUpPanel(
    input({ adStatus: adStatus({ grantedToday: 8, remainingToday: 0 }) }),
  )
  assert.equal(capped.primary, 'subscribe')
  assert.deepEqual(topUpSectionOrder(capped.primary), ['subscribe', 'ads'])
})

test('current plan matches account.plan exactly', () => {
  assert.equal(isCurrentTopUpPlan('pro', 'pro'), true)
  assert.equal(isCurrentTopUpPlan('free', 'pro'), false)
})

test('renewal hint appears inside three days of planExpiresAt only', () => {
  const soon = deriveTopUpPanel(
    input({
      account: { quotaRemaining: 1, plan: 'pro', planExpiresAt: NOW + 2 * DAY },
    }),
  )
  assert.equal(soon.renewSoon, true)
  assert.equal(soon.planExpiresInDays, 2)
  const far = deriveTopUpPanel(
    input({
      account: { quotaRemaining: 1, plan: 'pro', planExpiresAt: NOW + RENEW_HINT_WINDOW_MS + DAY },
    }),
  )
  assert.equal(far.renewSoon, false)
})