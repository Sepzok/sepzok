import { businessApi } from '../../../../src/lib/cloud/providers/api-client.ts'
import {
  parseRewardedPlans,
  type RewardedPlan,
} from '../../../../src/lib/points/rewardedPlan.ts'

/** `web` for web and packages without the ads plugin. */
export type PointsOffersPlatform = 'android' | 'ios' | 'web'

export type PointsOffersPrimary = 'ads' | 'subscribe'

export type PointsOffers = {
  plans: RewardedPlan[]
  primary: PointsOffersPrimary
}

function fail(field: string): never {
  throw new Error(`points offers: invalid ${field}`)
}

function obj(v: unknown, key: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(key)
  return v as Record<string, unknown>
}

function parsePrimary(raw: unknown): PointsOffersPrimary {
  if (raw !== 'ads' && raw !== 'subscribe') fail('primary')
  return raw
}

export function parsePointsOffers(raw: unknown): PointsOffers {
  const o = obj(raw, 'body')
  return {
    plans: parseRewardedPlans(o.plans),
    primary: parsePrimary(o.primary),
  }
}

export async function fetchPointsOffers(platform: PointsOffersPlatform): Promise<PointsOffers> {
  const raw = await businessApi<unknown>(
    'llm_proxy',
    `/v1/points/offers?platform=${encodeURIComponent(platform)}`,
  )
  return parsePointsOffers(raw)
}