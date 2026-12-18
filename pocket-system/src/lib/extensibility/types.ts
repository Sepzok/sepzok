/** Shared projection of Sepzok extensibility packs. Not a wire format. */
import { EXT_STUDIO_HARNESS_KIND } from './kinds.assembled.ts'

export const EXT_KINDS_WAVE1 = [
  'host-plugin',
  'light-app',
  'asset-kit',
  'agent-constraints',
  EXT_STUDIO_HARNESS_KIND,
  'capability-package',
] as const

export const EXT_KINDS_WAVE2 = [
  'skin',
  'scene',
  'actor-2d',
  'art-media',
] as const

export const EXT_KINDS = [...EXT_KINDS_WAVE1, ...EXT_KINDS_WAVE2] as const

export type ExtKind = (typeof EXT_KINDS)[number]

export type ExtVersionPolicy = 'pack' | 'app-shipped'

export type ExtSourceChannel =
  | 'official-builtin'
  | 'official-remote'
  | 'gateway'
  | 'user-file'
  | 'nearby'

export type ExtLifecycleStatus = 'active' | 'deprecated' | 'unmaintained'

export interface ExtLifecycle {
  status: ExtLifecycleStatus
  successorId?: string
}

export interface ExtIntegrity {
  sha256: string
}

export interface ExtContractRow {
  kind: ExtKind
  format: string
  schemaVersion: number
  id: string
  identityKey: string
  packVersion?: string
  versionPolicy: ExtVersionPolicy
  minAppVersion?: string
  permissions: string[]
  lifecycle: ExtLifecycle
  sourceChannel: ExtSourceChannel
  integrity?: ExtIntegrity
  /** True when the payload includes executable entry / apply() code. */
  hasExecutableEntry?: boolean
}

export type ExtVersionRelation = 'newer' | 'equal' | 'stale' | 'incomparable'

export const EXT_DIAGNOSTIC_CODES = [
  'host.toggle_off',
  'host.not_ready',
  'host.missing_service',
  'host.exclusive_blocked',
  'host.ready_but_not_desired',
  'host.missing_grant',
  'host.missing_host_plugin',
  'host.runtime_inactive',
  'harness.missing_pinned',
  'harness.too_heavy',
  'harness.entry',
  'kit.cloud_unavailable',
  'kit.version',
  'constraints.cloud_unavailable',
  'constraints.version',
  'constraints.gates',
  'ext.identity_weak',
  'ext.unknown_format',
  'ext.unknown_permission',
  'ext.missing_min_app',
  'ext.missing_integrity',
  'ext.executable_entry',
  'ext.unmaintained',
  'ext.version_stale',
  'ext.version_incomparable',
  'ext.missing_version_policy',
  'ext.unknown_lifecycle',
  'ext.missing_successor',
] as const

export type ExtDiagnosticCode = (typeof EXT_DIAGNOSTIC_CODES)[number]

export type ExtDiagnosticSeverity = 'error' | 'warn'

export interface ExtDiagnostic {
  code: ExtDiagnosticCode
  severity: ExtDiagnosticSeverity
  detail?: string
  nextPage?: string
}

export interface ExtCheckResult {
  errors: ExtDiagnostic[]
  warnings: ExtDiagnostic[]
}
