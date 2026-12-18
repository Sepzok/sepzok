import type { AppIcon } from '../../types.ts'

/** Logical environment id: local | bonded peer | cloud provider (see plugins for peer ids). */
export type EnvIdString = string

export type EnvKind = 'local' | 'peer' | 'cloud'

export type ParsedEnvId =
  | { kind: 'local' }
  | { kind: 'peer'; bondId: string }
  | { kind: 'cloud'; providerId: string }

/** Catalog row: meta only — never file bodies. */
export type EnvironmentCatalogRow = {
  packageKey: string
  name: string
  icon?: AppIcon
  /** True when row came from offline scope cache. */
  offline?: boolean
  /** Peer origin or cloud provider id for open/cache keys. */
  peerId?: string
  exportable?: boolean
  /** Local app id or cloud-cap app id when known (still no files). */
  id?: string
  updatedAt?: number
  /** Declared quickAction ids (for cross-env invoke directory). */
  actions?: string[]
  /** Declared input port ids. */
  ports?: string[]
}

export class EnvironmentError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'EnvironmentError'
    this.code = code
  }
}
