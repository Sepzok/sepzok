/** Shared L2 cloud types (stub + commercial). See docs/LOCAL_VS_CLOUD.md */

export type CloudFeature =
  | 'account'
  | 'llm_proxy'
  | 'web_search'
  | 'speech'
  | 'diagnostic_intake'
  | 'official_apps'
  | 'agent_constraints'
  | 'asset_kits'
  | 'art_media'
  | 'app_backup'
  | 'sync'
  | 'app_store'
  | 'hosted_gateway'
  | 'process_host'
  | 'cloud_fn'

export type ArtMediaKind = 'image' | 'audio' | 'model' | 'other'

export interface ArtMediaMeta {
  id: string
  title: string
  description: string
  tags: string[]
  kind: ArtMediaKind
  mime: string
  ext: string
  bytes: number
  sha256: string
  createdAt: number
  updatedAt: number
}

export type AiTransport = 'byok' | 'pocket_proxy'

export interface CloudAccount {
  id: string
  email: string
  phone?: string
  displayName?: string
  plan: string
  quotaLimit: number
  quotaUsed: number
  quotaRemaining: number
  quotaPeriodEnd?: number
  /** Points total: reward + purchased, unexpired. Contract 7.1. */
  quotaBonus?: { reward: number; purchased: number; nextExpiryAt: number | null }
  /** Paid plan end time, or null (free, or managed by the payment provider). */
  planExpiresAt?: number | null
  /** Next card-trial charge time (epoch ms), or null when not in a trial. */
  trialEndsAt?: number | null
  hasDiagnosticConsent: boolean
  accountStatus?: 'active' | 'disabled'
  backupSlotLimit?: number
  backupSlotLimitOverride?: number | null
  llmConfigSetId?: string | null
  llmModelGroupId?: string | null
}

export interface UserAppBackupMeta {
  id: string
  userId: string
  createdAt: number
  sizeBytes: number
  sha256: string
  appCount: number
  summary: string
}

export type OfficialAppKind = 'app' | 'home' | 'skin'

export type OfficialAppTier = 'simple' | 'standard' | 'complex'
export type OfficialAppSource = 'builtin' | 'cloud'

export interface OfficialAppMeta {
  id: string
  name: string
  description: string
  version: string
  sha256: string
  /** Present on curated catalogs; older servers may omit (client derives from package). */
  kind?: OfficialAppKind
  /** Optional curated fields (client registry may fill when absent). */
  tier?: OfficialAppTier
  source?: OfficialAppSource
  domain?: string
}

/** @deprecated Prefer ServiceProfile; kept for prefs migration. */
export type UserMode = 'standard' | 'geek'

/** Runtime online-service type (see serviceProfile.ts). */
export type ServiceProfile = 'official' | 'selfhost' | 'offline'

export interface CloudUiPrefs {
  /**
   * Online services master switch. Set by login (true) / logout (false)
   * when profile is not offline.
   */
  enabled: boolean
  /** @deprecated Use legalAcceptedVersion in service state. */
  privacyAccepted?: boolean
  /** @deprecated Prefer ServiceProfile. */
  userMode?: UserMode
}
