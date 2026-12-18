/**
 * Gateway host-plugin manifest schema (Phase E1) + E2 hardening.
 */
import type { ContributionPointId, HostContribution } from './contributions.ts'
import { isSettingsPage } from '../settingsNav.ts'
import { GATEWAY_BLOCKED_PROVIDE_SPACES as GATEWAY_BLOCKED_PROVIDE_SPACE_LIST } from './centralRegistry.generated.ts'
import type { HostLayer, HostPluginKind } from './hostPlugins.ts'
import { resolveStateByName } from './hostPluginState.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import type { ShellHostTabType } from '../shellNav.ts'

export type HostPluginManifestSource = 'gateway'

export interface HostPluginManifest {
  id: string
  kind: HostPluginKind
  layer: HostLayer
  provides: string[]
  requires: string[]
  titleKey: string
  summaryKey: string
  resolveState: string
  permissions?: string[]
  hostUserToggle?: { defaultEnabled: boolean }
  exclusivePriority?: number
  contributions?: HostContribution[]
  source?: HostPluginManifestSource
}

/** Gateway plugins may not take exclusive UI surfaces (official compile-time only). */
export const GATEWAY_BLOCKED_PROVIDE_SPACES = new Set<string>(GATEWAY_BLOCKED_PROVIDE_SPACE_LIST)

/** L1 inject spaces allowed via permissions (E2). */
export const HOST_PLUGIN_PERMISSION_SPACES: Record<string, readonly string[]> = {
  'capability.http': [HOST_SPACES.http],
  'capability.mcp': [HOST_SPACES.mcp],
  'web.search': [HOST_SPACES.webSearch],
  'notify.remind': [HOST_SPACES.notifyRemind],
  'share.send': [HOST_SPACES.shareSend],
  'device.wake': [HOST_SPACES.deviceWake],
  'device.haptic': [HOST_SPACES.deviceHaptic],
  'device.media': [HOST_SPACES.deviceMedia],
  'device.activity': [HOST_SPACES.deviceActivity],
  'device.motion': [HOST_SPACES.deviceMotion],
  'gamepad.bridge': [HOST_SPACES.deviceGamepad],
}

/** Contribution anchors allowed for gateway manifests (E2). */
export const HOST_PLUGIN_PERMISSION_CONTRIBUTIONS: Record<
  string,
  readonly ContributionPointId[]
> = {
  'ui.shell.tab': ['shell.tab'],
  'startup.gate': ['startup.gate'],
  'settings.nav': ['settings.nav'],
}

export const GATEWAY_HOST_PLUGIN_PERMISSIONS = new Set([
  ...Object.keys(HOST_PLUGIN_PERMISSION_SPACES),
  ...Object.keys(HOST_PLUGIN_PERMISSION_CONTRIBUTIONS),
])

export const GATEWAY_MAX_EXCLUSIVE_PRIORITY = 40

export const GATEWAY_ALLOWED_LAYERS = new Set<HostLayer>(['L0', 'L1'])

const ALL_HOST_SPACES = new Set<string>(Object.values(HOST_SPACES))

const GATEWAY_CONTRIBUTION_POINTS = new Set<ContributionPointId>([
  'shell.tab',
  'startup.gate',
  'settings.nav',
])

/** Registered from TypeScript. JSON has no component or function for these. */
const TYPESCRIPT_CONTRIBUTION_POINTS = new Set<string>([
  'home.tier',
  'device.menu',
  'settings.section',
  'settings.hubRow',
  'settings.page',
  'settings.pageSection',
  'settings.aboutFooter',
  'settings.rootFooter',
  'host.overlay',
  'environment.provider',
  'mesh.direction',
  'ai.source',
  'ai.generation',
  'ondevice.engine',
  'capability.modulePanel',
])

const SHELL_TAB_TYPES = new Set<ShellHostTabType>([
  'home',
  'library',
  'discover',
  'settings',
  'studio',
])

export function allowedSpacesForPermissions(
  permissions: string[] | undefined,
): Set<string> {
  const out = new Set<string>()
  if (!permissions?.length) return out
  for (const perm of permissions) {
    for (const space of HOST_PLUGIN_PERMISSION_SPACES[perm] ?? []) {
      out.add(space)
    }
  }
  return out
}

export function allowedContributionPointsForPermissions(
  permissions: string[] | undefined,
): Set<ContributionPointId> {
  const out = new Set<ContributionPointId>()
  if (!permissions?.length) return out
  for (const perm of permissions) {
    for (const point of HOST_PLUGIN_PERMISSION_CONTRIBUTIONS[perm] ?? []) {
      out.add(point)
    }
  }
  return out
}

export function manifestPermissionsValid(permissions: string[] | undefined): boolean {
  if (!permissions?.length) return false
  return permissions.every((perm) => GATEWAY_HOST_PLUGIN_PERMISSIONS.has(perm))
}

export function manifestProvidesAllowed(manifest: HostPluginManifest): boolean {
  const allowed = allowedSpacesForPermissions(manifest.permissions)
  if (!allowed.size) return false
  if (!manifest.provides.every((space) => allowed.has(space))) return false
  return !manifest.provides.some((space) => GATEWAY_BLOCKED_PROVIDE_SPACES.has(space))
}

export function manifestRequiresAllowed(manifest: HostPluginManifest): boolean {
  if (!manifest.requires.length) return true
  return manifest.requires.every((space) => ALL_HOST_SPACES.has(space))
}

function parseShellTab(raw: unknown): HostContribution['shellTab'] | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const type = typeof o.type === 'string' ? o.type.trim() : ''
  if (type === 'app') {
    const appId = typeof o.appId === 'string' ? o.appId.trim() : ''
    if (!appId) return null
    return {
      type: 'app',
      appId,
      label: typeof o.label === 'string' ? o.label : undefined,
      iconKey: typeof o.iconKey === 'string' ? o.iconKey : undefined,
    }
  }
  if (!SHELL_TAB_TYPES.has(type as ShellHostTabType)) return null
  return {
    type: type as ShellHostTabType,
    label: typeof o.label === 'string' ? o.label : undefined,
    iconKey: typeof o.iconKey === 'string' ? o.iconKey : undefined,
  }
}

function parseSettingsNav(
  raw: unknown,
): HostContribution['settingsNav'] | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const parent = typeof o.parent === 'string' ? o.parent.trim() : ''
  const targetPage = typeof o.targetPage === 'string' ? o.targetPage.trim() : ''
  const titleKey = typeof o.titleKey === 'string' ? o.titleKey.trim() : ''
  if (!isSettingsPage(parent) || !isSettingsPage(targetPage) || !titleKey) {
    return null
  }
  const groupTagRaw = typeof o.groupTag === 'string' ? o.groupTag.trim() : ''
  const groupTag =
    groupTagRaw === 'debug' || groupTagRaw === 'studio' || groupTagRaw === 'local'
      ? groupTagRaw
      : undefined
  return {
    parent,
    targetPage,
    titleKey,
    previewKey: typeof o.previewKey === 'string' ? o.previewKey : undefined,
    groupTag,
  }
}

export function parseGatewayContributions(
  raw: unknown,
  permissions: string[] | undefined,
): HostContribution[] | null {
  if (raw == null) return []
  if (!Array.isArray(raw)) return null
  const allowedPoints = allowedContributionPointsForPermissions(permissions)
  const out: HostContribution[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') return null
    const o = row as Record<string, unknown>
    const point = typeof o.point === 'string' ? o.point.trim() : ''
    const id = typeof o.id === 'string' ? o.id.trim() : ''
    if (TYPESCRIPT_CONTRIBUTION_POINTS.has(point)) continue
    if (!GATEWAY_CONTRIBUTION_POINTS.has(point as ContributionPointId) || !id) {
      return null
    }
    if (!allowedPoints.has(point as ContributionPointId)) return null
    const contribution: HostContribution = {
      point: point as ContributionPointId,
      id,
      pluginId: '',
    }
    if (typeof o.order === 'number') contribution.order = o.order
    if (typeof o.group === 'string') contribution.group = o.group
    if (point === 'shell.tab') {
      const shellTab = parseShellTab(o.shellTab)
      if (!shellTab) return null
      contribution.shellTab = shellTab
    }
    if (point === 'settings.nav') {
      const settingsNav = parseSettingsNav(o.settingsNav)
      if (!settingsNav) return null
      contribution.settingsNav = settingsNav
    }
    out.push(contribution)
  }
  return out
}

export function manifestContributionsAllowed(
  manifest: HostPluginManifest,
): boolean {
  const contributions = manifest.contributions ?? []
  if (!contributions.length) return true
  const allowedPoints = allowedContributionPointsForPermissions(manifest.permissions)
  return contributions.every((c) => allowedPoints.has(c.point))
}

export function parseHostPluginManifest(raw: unknown): HostPluginManifest | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id.trim() : ''
  const kind = typeof o.kind === 'string' ? o.kind.trim() : ''
  const layer = o.layer === 'L0' || o.layer === 'L1' || o.layer === 'L2' ? o.layer : null
  if (!id || !kind || !layer || !GATEWAY_ALLOWED_LAYERS.has(layer)) return null
  if (typeof o.resolveState !== 'string' || !o.resolveState.trim()) {
    throw new Error('gateway manifest resolveState is missing')
  }
  resolveStateByName(o.resolveState.trim())
  if (typeof o.titleKey !== 'string' || typeof o.summaryKey !== 'string') return null
  const provides = Array.isArray(o.provides)
    ? o.provides.filter((s): s is string => typeof s === 'string')
    : []
  const requires = Array.isArray(o.requires)
    ? o.requires.filter((s): s is string => typeof s === 'string')
    : []
  if (!provides.length || !provides.every((s) => ALL_HOST_SPACES.has(s))) return null
  const permissions = Array.isArray(o.permissions)
    ? o.permissions.filter((s): s is string => typeof s === 'string')
    : undefined
  if (!manifestPermissionsValid(permissions)) return null
  const contributions = parseGatewayContributions(o.contributions, permissions)
  if (contributions === null) return null
  const manifest: HostPluginManifest = {
    id,
    kind: kind as HostPluginKind,
    layer,
    provides,
    requires,
    titleKey: o.titleKey,
    summaryKey: o.summaryKey,
    resolveState: o.resolveState.trim(),
    permissions,
    contributions,
    source: 'gateway',
  }
  if (typeof o.exclusivePriority === 'number') {
    if (o.exclusivePriority > GATEWAY_MAX_EXCLUSIVE_PRIORITY) return null
    manifest.exclusivePriority = o.exclusivePriority
  }
  if (
    o.hostUserToggle &&
    typeof o.hostUserToggle === 'object' &&
    (o.hostUserToggle as { defaultEnabled?: unknown }).defaultEnabled === true
  ) {
    return null
  }
  if (!manifestRequiresAllowed(manifest)) return null
  if (!manifestProvidesAllowed(manifest)) return null
  if (!manifestContributionsAllowed(manifest)) return null
  return manifest
}
