import { AGENT_TOOLS } from '../agent/tools/schemas.ts'
import type { AgentToolName } from '../agent/tools/types.ts'
import {
  LIGHT_APP_CAPABILITY_NAMES as LIGHT_APP_CAPABILITY_LIST,
  LIGHT_APP_CONNECTION_IDS as LIGHT_APP_CONNECTION_LIST,
} from '../capability/centralRegistry.generated.ts'
import { GATEWAY_HOST_PLUGIN_PERMISSIONS } from '../capability/hostPluginManifest.ts'
import { diagnostic } from './diagnostics.ts'
import { EXT_STUDIO_HARNESS_KIND } from './kinds.assembled.ts'
import { projectRaw } from './project.ts'
import type {
  ExtCheckResult,
  ExtContractRow,
  ExtDiagnostic,
  ExtKind,
} from './types.ts'
import { EXT_KINDS } from './types.ts'

const KNOWN_KINDS = new Set<string>(EXT_KINDS)

const LIGHT_APP_CONNECTION_IDS = new Set<string>(LIGHT_APP_CONNECTION_LIST)
const LIGHT_APP_CAPABILITY_NAMES = new Set<string>(LIGHT_APP_CAPABILITY_LIST)

const HARNESS_TOOLS = new Set(
  AGENT_TOOLS.map((tool) => tool.function.name as AgentToolName),
)

const LIFECYCLE = new Set(['active', 'deprecated', 'unmaintained'])

const SHA_RE = /^[a-f0-9]{64}$/i

const REMOTE_INTEGRITY_KINDS = new Set<ExtKind>([
  'asset-kit',
  'agent-constraints',
])

export function checkExtContract(
  row: ExtContractRow,
  opts?: { official?: boolean; siblings?: ExtContractRow[] },
): ExtCheckResult {
  const errors: ExtDiagnostic[] = []
  const warnings: ExtDiagnostic[] = []

  if (!KNOWN_KINDS.has(row.kind) || !row.format) {
    errors.push(diagnostic('ext.unknown_format', 'error', row.format || row.kind))
    return { errors, warnings }
  }

  if (!row.identityKey.trim()) {
    const d = diagnostic('ext.identity_weak', opts?.official ? 'error' : 'warn')
    if (d.severity === 'error') errors.push(d)
    else warnings.push(d)
  }

  if (row.versionPolicy !== 'pack' && row.versionPolicy !== 'app-shipped') {
    errors.push(diagnostic('ext.missing_version_policy', 'error'))
  } else if (row.versionPolicy === 'pack' && !row.packVersion?.trim()) {
    const userLight =
      row.kind === 'light-app' &&
      !opts?.official &&
      (row.sourceChannel === 'user-file' || row.sourceChannel === 'nearby')
    if (userLight) {
      warnings.push(diagnostic('ext.version_incomparable', 'warn'))
    } else {
      errors.push(diagnostic('ext.missing_version_policy', 'error', 'packVersion'))
    }
  }

  if (
    row.sourceChannel === 'official-remote' &&
    REMOTE_INTEGRITY_KINDS.has(row.kind)
  ) {
    if (!row.minAppVersion?.trim()) {
      errors.push(diagnostic('ext.missing_min_app', 'error'))
    }
    if (!row.integrity?.sha256 || !SHA_RE.test(row.integrity.sha256)) {
      errors.push(diagnostic('ext.missing_integrity', 'error'))
    }
  }

  for (const perm of row.permissions) {
    if (!permissionAllowed(row, perm)) {
      errors.push(diagnostic('ext.unknown_permission', 'error', perm))
    }
  }

  if (
    row.hasExecutableEntry &&
    row.sourceChannel !== 'official-builtin'
  ) {
    errors.push(diagnostic('ext.executable_entry', 'error'))
  }

  if (!LIFECYCLE.has(row.lifecycle.status)) {
    errors.push(diagnostic('ext.unknown_lifecycle', 'error', row.lifecycle.status))
  } else if (
    row.lifecycle.status === 'unmaintained' &&
    row.lifecycle.successorId
  ) {
    const sid = row.lifecycle.successorId
    const found = (opts?.siblings ?? []).some(
      (sib) =>
        sib.kind === row.kind &&
        (sib.id === sid || sib.identityKey === sid),
    )
    if (!found) {
      errors.push(diagnostic('ext.missing_successor', 'error', sid))
    }
  }

  return { errors, warnings }
}

function permissionAllowed(row: ExtContractRow, perm: string): boolean {
  if (!perm.trim()) return false
  if (row.kind === 'host-plugin') {
    if (row.sourceChannel === 'official-builtin') return true
    return GATEWAY_HOST_PLUGIN_PERMISSIONS.has(perm)
  }
  if (row.kind === 'light-app') {
    if (LIGHT_APP_CONNECTION_IDS.has(perm)) return true
    if (LIGHT_APP_CAPABILITY_NAMES.has(perm)) return true
    if (perm.startsWith('pocket-')) return false
    return true
  }
  if (row.kind === EXT_STUDIO_HARNESS_KIND) {
    return HARNESS_TOOLS.has(perm as AgentToolName)
  }
  return perm.length > 0
}

export function checkRawExt(input: unknown): ExtCheckResult {
  const row = projectRaw(input)
  if (!row) {
    return {
      errors: [diagnostic('ext.unknown_format', 'error')],
      warnings: [],
    }
  }
  if (isThinLightAppEnvelope(input, row)) {
    return {
      errors: [diagnostic('ext.unknown_format', 'error', 'thin')],
      warnings: [],
    }
  }
  return checkExtContract(row)
}

function isThinLightAppEnvelope(input: unknown, row: ExtContractRow): boolean {
  if (row.kind !== 'light-app') return false
  if (row.identityKey.trim() || row.packVersion?.trim()) return false
  if (!input || typeof input !== 'object' || Array.isArray(input)) return true
  const rec = input as Record<string, unknown>
  const app =
    rec.app && typeof rec.app === 'object' && !Array.isArray(rec.app)
      ? (rec.app as { files?: Record<string, unknown> })
      : null
  const files = app?.files
  return !files || Object.keys(files).length === 0
}
