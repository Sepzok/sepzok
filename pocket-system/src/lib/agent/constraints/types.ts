/** Sepzok Agent constraint pack — online-upgradable L2 body + L0 gate metadata. */

export const CONSTRAINT_PACK_FORMAT = 'sepzok-agent-constraints' as const
export const CONSTRAINT_PACK_SCHEMA_VERSION = 1 as const

export type ConstraintLayer = 'hard' | 'soft' | 'index' | 'guide'

export type ConstraintCategory =
  | 'gate'
  | 'runtime'
  | 'workflow'
  | 'storage'
  | 'layout'
  | 'heavy'
  | 'harness'
  | 'api'

export interface ConstraintEntry {
  id: string
  layer: ConstraintLayer
  category: ConstraintCategory
  summary: string
  /**
   * Enforcement pointer:
   * - gate:<id> — L0 code gate (not remotely disableable)
   * - example:<id> — platform-examples
   * - workflow:<id> — agent workflows
   * - prompt — soft prose in pack body / system index
   */
  enforcement: string
  /** Soft / index body shown via tools; L0 may omit or keep short meta. */
  body?: string
  /** Named unit-test anchors for L0 matrix (file or describe title). */
  tests?: string[]
}

export interface ConstraintWorkflow {
  id: string
  title: string
  body: string
}

export interface ConstraintExample {
  id: string
  title: string
  description: string
  body: string
  heavy?: boolean
}

export interface ConstraintGuideTails {
  light: string
  heavy: string
}

export interface ConstraintPack {
  format: typeof CONSTRAINT_PACK_FORMAT
  version: typeof CONSTRAINT_PACK_SCHEMA_VERSION
  packVersion: string
  minAppVersion: string
  requiredGateIds: string[]
  constraints: ConstraintEntry[]
  workflows: ConstraintWorkflow[]
  examples: ConstraintExample[]
  guideTails: ConstraintGuideTails
}

export interface ConstraintPackCatalogMeta {
  id: string
  name: string
  description: string
  packVersion: string
  minAppVersion: string
  sha256: string
  file: string
}
