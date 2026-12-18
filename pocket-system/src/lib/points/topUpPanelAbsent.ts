import type { RewardedPlan } from './rewardedPlan.ts'

export type OffersPrimary = 'ads' | 'subscribe'

export const RENEW_HINT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000

export type RewardedAdStatus = {
  configured: boolean
  rewardTokens: number
  dailyCap: number
  grantedToday: number
  remainingToday: number
  nextAvailableAt: number | null
  referenceCreatePoints: number
}

export type TopUpPanelInput = {
  adStatus: RewardedAdStatus | null
  plans: RewardedPlan[]
  offersPrimary: OffersPrimary | null
  loggedIn: boolean
  subscribeAvailable: boolean
  account: {
    quotaRemaining: number
    plan: string
    planExpiresAt: number | null
  } | null
  lastSpend: number | null
  now: number
}

export type AdsCard = {
  rewardPoints: number
  dailyCap: number
  grantedToday: number
  remainingToday: number
  dailyFull: boolean
  waitMs: number
  createsPerDay: number | null
  estimateBasis: 'lastSpend' | 'reference' | null
  estimateCreatePoints: number | null
}

export type SubscribeCard = {
  plans: RewardedPlan[]
  promoted: boolean
}

export type TopUpPanel = {
  loginRequired: boolean
  ads: AdsCard | null
  subscribe: SubscribeCard | null
  primary: 'ads' | 'subscribe' | null
  renewSoon: boolean
  planExpiresInDays: number | null
  quotaRemaining: number | null
}

export function deriveTopUpPanel(input: TopUpPanelInput): TopUpPanel {
  return {
    loginRequired: !input.loggedIn,
    ads: null,
    subscribe: null,
    primary: null,
    renewSoon: false,
    planExpiresInDays: null,
    quotaRemaining: input.account ? input.account.quotaRemaining : null,
  }
}

export function topUpSectionOrder(
  primary: TopUpPanel['primary'],
): Array<'ads' | 'subscribe'> {
  if (primary === 'subscribe') return ['subscribe', 'ads']
  return ['ads', 'subscribe']
}

export function isCurrentTopUpPlan(accountPlan: string | null, planId: string): boolean {
  return accountPlan != null && accountPlan !== '' && accountPlan === planId
}