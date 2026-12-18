import type { RewardedPlan } from './rewardedPlan.ts'

/** `web` for web and packages without the ads plugin. */
export type PointsOffersPlatform = 'android' | 'ios' | 'web'

export type PointsOffersPrimary = 'ads' | 'subscribe'

export type PointsOffers = {
  plans: RewardedPlan[]
  primary: PointsOffersPrimary
}

export function parsePointsOffers(_raw: unknown): PointsOffers {
  throw new Error('points subscription plugin is not installed')
}

export async function fetchPointsOffers(
  _platform: PointsOffersPlatform,
): Promise<PointsOffers> {
  throw new Error('points subscription plugin is not installed')
}