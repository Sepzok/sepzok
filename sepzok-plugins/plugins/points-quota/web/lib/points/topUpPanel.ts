import type { RewardedPlan } from '../../../../../src/lib/points/rewardedPlan.ts'

export type OffersPrimary = 'ads' | 'subscribe'

export const RENEW_HINT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000

/** Ad-card fields for deriveTopUpPanel (no subscribe plans or server primary). */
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
  /** null when this shell cannot read reward ad status (web or unsupported package). */
  adStatus: RewardedAdStatus | null
  plans: RewardedPlan[]
  /** From GET /v1/points/offers. Used when both cards show and subscribe is not promoted. */
  offersPrimary: OffersPrimary | null
  loggedIn: boolean
  /** Payment entry exists on this build (domestic pricing page or Paddle checkout). */
  subscribeAvailable: boolean
  account: {
    quotaRemaining: number
    plan: string
    planExpiresAt: number | null
  } | null
  /** Last real create spend in points. null when the user has never finished one. */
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
  const base = {
    quotaRemaining: input.account ? input.account.quotaRemaining : null,
  }
  if (!input.loggedIn) {
    return {
      ...base,
      loginRequired: true,
      ads: null,
      subscribe: null,
      primary: null,
      renewSoon: false,
      planExpiresInDays: null,
    }
  }

  const status = input.adStatus
  const adsVisible = status !== null && status.configured

  let ads: AdsCard | null = null
  if (status && adsVisible) {
    const basisValue =
      input.lastSpend != null && input.lastSpend > 0
        ? input.lastSpend
        : status.referenceCreatePoints > 0
          ? status.referenceCreatePoints
          : null
    const estimateBasis: AdsCard['estimateBasis'] =
      basisValue == null
        ? null
        : input.lastSpend != null && input.lastSpend > 0
          ? 'lastSpend'
          : 'reference'
    const dayPoints = status.rewardTokens * status.dailyCap
    ads = {
      rewardPoints: status.rewardTokens,
      dailyCap: status.dailyCap,
      grantedToday: status.grantedToday,
      remainingToday: status.remainingToday,
      dailyFull: status.remainingToday <= 0,
      waitMs:
        status.nextAvailableAt != null && status.nextAvailableAt > input.now
          ? status.nextAvailableAt - input.now
          : 0,
      createsPerDay: basisValue == null ? null : Math.floor(dayPoints / basisValue),
      estimateBasis,
      estimateCreatePoints: basisValue,
    }
  }

  const expiresAt = input.account?.planExpiresAt ?? null
  const diff = expiresAt != null ? expiresAt - input.now : null
  const renewSoon = diff != null && diff > 0 && diff <= RENEW_HINT_WINDOW_MS
  const exhausted =
    input.account != null && Number.isFinite(input.account.quotaRemaining)
      ? input.account.quotaRemaining <= 0
      : false

  const subscribe: SubscribeCard | null = input.subscribeAvailable
    ? {
        plans: input.plans,
        promoted:
          (ads?.dailyFull ?? false) ||
          exhausted ||
          renewSoon ||
          status == null,
      }
    : null

  let primary: TopUpPanel['primary'] = null
  if (ads && subscribe) {
    if (subscribe.promoted) {
      primary = 'subscribe'
    } else if (input.offersPrimary == null) {
      throw new Error('top up panel: offers primary is required when both cards show')
    } else {
      primary = input.offersPrimary
    }
  } else if (ads) {
    primary = 'ads'
  } else if (subscribe) {
    primary = 'subscribe'
  }

  return {
    ...base,
    loginRequired: false,
    ads,
    subscribe,
    primary,
    renewSoon,
    planExpiresInDays: renewSoon && diff != null ? Math.ceil(diff / (24 * 60 * 60 * 1000)) : null,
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