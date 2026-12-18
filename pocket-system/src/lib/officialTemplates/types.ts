/** Official template catalog types (copy-to-use; not personal apps). */

export type OfficialTier = 'simple' | 'standard' | 'complex'
export type OfficialSource = 'builtin' | 'cloud'
/** Discover shelf role for kind=app. Examples are not default-activated. */
export type OfficialShelfRole = 'example' | 'app'
export type OfficialTemplateKind =
  | 'app'
  | 'home'
  | 'skin'
  | 'scene'
  | 'domain'
export type OfficialStatus = 'doc' | 'stub' | 'ready'

export interface OfficialTemplateMeta {
  id: string
  /** Display name (zh primary; i18n keys optional later). */
  name: string
  description: string
  kind: OfficialTemplateKind
  tier: OfficialTier
  source: OfficialSource
  domain: string
  status: OfficialStatus
  version: string
  /** Required for kind=app. Built-in apps default to example; cloud apps default to app. */
  shelfRole?: OfficialShelfRole
  packageKey?: string
  /** Slug under presets dir / official-apps pack filename. */
  packageSlug?: string
  platformExampleIds?: string[]
  createGuideExampleId?: string
  heavy?: boolean
  studioReference: boolean
  /** sceneKey for kind=scene */
  sceneKey?: string
  /** Builtin chrome skin id when kind=skin and no sepzap-skin pack */
  chromeSkinId?: string
}

export type AppOrigin =
  | {
      type: 'official-copy'
      templateId: string
      templateVersion: string
      copiedAt: number
    }
  | {
      type: 'official-trial'
      templateId: string
      templateVersion: string
      source: 'builtin' | 'cloud'
      createdAt: number
      /** Sliding expiry: lastOpenedAt + TTL */
      expiresAt: number
    }
  | {
      type: 'legacy-preset'
      templateId: string
    }
