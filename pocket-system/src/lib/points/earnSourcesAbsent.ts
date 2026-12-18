import type { RewardedAdStatus } from './topUpPanelAbsent.ts'

export type PointsOffersPlatform = 'android' | 'ios' | 'web'

export type EarnResult = 'credited' | 'closed' | 'failed' | 'login'

export type EarnContext = {
  appId: string | null
  loggedIn: boolean
  goLogin: () => void
  platform: PointsOffersPlatform
}

export type EarnSource = {
  id: string
  label: string
  available: (ctx: EarnContext) => boolean
  run: (ctx: EarnContext) => Promise<EarnResult>
  loadRewardedAdStatus?: (ctx: EarnContext) => Promise<RewardedAdStatus | null>
}

export function registerEarnSource(_source: EarnSource): void {}

export function listEarnSources(): EarnSource[] {
  return []
}

export function listAvailableEarnSources(_ctx: EarnContext): EarnSource[] {
  return []
}

export function resetEarnSourcesForTests(): void {}