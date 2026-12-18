/**
 * Earn sources: the ways a user can gain points. The kernel owns the registry
 * and the list it renders; each source is registered by the plugin that offers
 * it, from that plugin's host unit `install()`.
 */
/** Platforms accepted by GET /v1/points/offers. */
export type PointsOffersPlatform = 'android' | 'ios' | 'web'
import type { RewardedAdStatus } from './topUpPanel.ts'

/**
 * `login`: nothing ran; the user was sent to sign in.
 * `closed` and `failed`: nothing was granted.
 */
export type EarnResult = 'credited' | 'closed' | 'failed' | 'login'

export type EarnContext = {
  /** Studio app to return to after login. null from settings. */
  appId: string | null
  loggedIn: boolean
  /** Opens the account page. A source calls it only when `loggedIn` is false. */
  goLogin: () => void
  platform: PointsOffersPlatform
}

export type EarnSource = {
  id: string
  label: string
  /** Sync check: this source can run on this build right now. */
  available: (ctx: EarnContext) => boolean
  /**
   * Runs the source once. Only `credited` means the cloud ledger may have
   * changed; the kernel re-reads the account after it.
   */
  run: (ctx: EarnContext) => Promise<EarnResult>
  /** Ad-card fields for the points top-up sheet when this source is ads. */
  loadRewardedAdStatus?: (ctx: EarnContext) => Promise<RewardedAdStatus | null>
}

const sources = new Map<string, EarnSource>()

export function registerEarnSource(source: EarnSource): void {
  if (!source.id) throw new Error('earn source id is required')
  if (sources.has(source.id)) {
    throw new Error(`earn source already registered: ${source.id}`)
  }
  sources.set(source.id, source)
}

/** Every registered source, in registration order. */
export function listEarnSources(): EarnSource[] {
  return [...sources.values()]
}

/** Registered sources whose `available` holds for this context. */
export function listAvailableEarnSources(ctx: EarnContext): EarnSource[] {
  return listEarnSources().filter((source) => source.available(ctx))
}

export function resetEarnSourcesForTests(): void {
  sources.clear()
}
