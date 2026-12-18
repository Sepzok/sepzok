/**
 * Host plugin management catalog — runtime state layered on resolved metadata.
 */
import type { SettingsPage } from '../settingsNav.ts'
import {
  type HostPluginDefinition,
  isHostPluginApplied,
  listRegisteredHostPlugins,
  pluginRequiredServices,
} from './context.ts'
import { computeDesiredHostPlugins, computePluginBlockingReason } from './reconcile.ts'
import type { HostContribution, ContributionPointId } from './contributions.ts'
import type { HostRuntimeInput } from './context.ts'
import type { FiberState } from './types.ts'
import type { HostPluginKind, HostLayer } from './hostPlugins.ts'
import {
  getHostPlugin,
  isHostPluginCatalogVisible,
} from './hostPlugins.ts'
import {
  resolveHostPluginCatalogMeta,
  type HostPluginCatalogTier,
  type HostPluginManageMode,
} from './hostPluginMeta.ts'

export type { HostPluginCatalogTier, HostPluginManageMode } from './hostPluginMeta.ts'

/** @deprecated Use dynamic groupId from metadata. Kept for tests referencing legacy ids. */
export type HostPluginManageGroup =
  | 'core'
  | 'shell'
  | 'ai'
  | 'speech'
  | 'capability'
  | 'ui'
  | 'device'

export type HostPluginRuntimeStatus = 'applied' | 'ready' | 'pending' | 'disabled'

export type HostImpactItem =
  | { kind: 'shellTab'; tabType: string; appId?: string }
  | { kind: 'startupGate'; gateId: string }
  | { kind: 'settingsNav'; targetPage: SettingsPage; titleKey: string }
  | { kind: 'provides'; space: string }
  | { kind: 'slot'; slotId: string; role: string; policy: string }
  | { kind: 'consumes'; space: string; optional?: boolean }

export type HostPluginManageRow = {
  id: string
  kind: HostPluginKind
  layer: HostLayer
  groupId: string
  groupTitleKey: string
  groupOrder: number
  order: number
  parentId?: string
  dependsOn: string[]
  tier: HostPluginCatalogTier
  titleKey: string
  /** When set, UI shows this instead of t(titleKey) — e.g. light-app name. */
  displayTitle?: string
  summaryKey: string
  summaryParams?: Record<string, string>
  manageMode: HostPluginManageMode
  runtimeStatus: HostPluginRuntimeStatus
  blockingReason?: import('./reconcile.ts').HostPluginBlockingReason
  fiberState?: FiberState
  provides: string[]
  injectRequired: string[]
  injectOptional: string[]
  slot?: { id: string; role: string; policy: string }
  contributions: HostContribution[]
  hostImpact: HostImpactItem[]
  settingsLink?: SettingsPage
  selectionHintKey?: string
  /** Active selection for manageMode selection rows. */
  isSelected?: boolean
  /** Origin badge: official / gateway / runtime. */
  source?: 'official' | 'gateway' | 'runtime' | 'disabled'
}

export type HostPluginManageNode = {
  row: HostPluginManageRow
  children: HostPluginManageNode[]
}

export type HostPluginCatalogSection = {
  groupId: string
  groupTitleKey: string
  groupOrder: number
  roots: HostPluginManageNode[]
  primaryCount: number
  variantCount: number
}

function deriveHostImpact(plugin: HostPluginDefinition): HostImpactItem[] {
  const out: HostImpactItem[] = []
  for (const c of plugin.contributions ?? []) {
    if (c.point === 'shell.tab' && c.shellTab) {
      out.push({
        kind: 'shellTab',
        tabType: c.shellTab.type,
        appId: c.shellTab.type === 'app' ? c.shellTab.appId : undefined,
      })
    }
    if (c.point === 'startup.gate') {
      out.push({ kind: 'startupGate', gateId: c.id })
    }
    if (c.point === 'settings.nav' && c.settingsNav) {
      out.push({
        kind: 'settingsNav',
        targetPage: c.settingsNav.targetPage,
        titleKey: c.settingsNav.titleKey,
      })
    }
  }
  for (const space of plugin.provides) {
    out.push({ kind: 'provides', space })
  }
  if (plugin.slot) {
    out.push({
      kind: 'slot',
      slotId: plugin.slot.id,
      role: plugin.slot.role,
      policy: plugin.slot.policy,
    })
  }
  for (const space of plugin.inject?.required ?? []) {
    out.push({ kind: 'consumes', space, optional: false })
  }
  for (const space of plugin.inject?.optional ?? []) {
    out.push({ kind: 'consumes', space, optional: true })
  }
  return out
}

function isPluginSelected(
  plugin: HostPluginDefinition,
  input: HostRuntimeInput,
): boolean {
  const meta = resolveHostPluginCatalogMeta(plugin)
  if (meta.manageMode !== 'selection') return false
  if (plugin.selected) return plugin.selected(input)
  if (plugin.kind === 'home') {
    return input.activeHomePluginId === plugin.id
  }
  if (plugin.kind === 'skin') {
    if (plugin.id === 'skin-user') return input.activeSkinId.startsWith('user_')
    return false
  }
  if (plugin.kind === 'studio-chrome') {
    return input.activeStudioChromeId === plugin.id
  }
  if (plugin.kind === 'speech-io') {
    return (
      input.speechAsrPluginId === plugin.id ||
      input.speechTtsPluginId === plugin.id
    )
  }
  return false
}

function pluginSource(
  plugin: HostPluginDefinition,
): HostPluginManageRow['source'] {
  if (plugin.source) return plugin.source
  if (plugin.id.startsWith('conn-')) return 'gateway'
  if (plugin.kind === 'light-app-instance') return 'runtime'
  return 'official'
}

function runtimeStatusFor(
  plugin: HostPluginDefinition,
  input: HostRuntimeInput,
  desired: Set<string>,
): HostPluginRuntimeStatus {
  if (plugin.hostUserToggle && !input.isHostPluginUserEnabled(plugin.id)) {
    return 'disabled'
  }
  if (isHostPluginApplied(plugin.id)) return 'applied'
  if (desired.has(plugin.id)) return 'ready'
  if (plugin.ready?.(input)) return 'ready'
  return 'pending'
}

function fiberStateFor(
  plugin: HostPluginDefinition,
  input: HostRuntimeInput,
): FiberState | undefined {
  const catalog = getHostPlugin(plugin.id)
  const read = plugin.readFiberState ?? catalog?.readFiberState
  if (!read) return undefined
  return read(input)
}

export function buildHostPluginManageRow(
  plugin: HostPluginDefinition,
  input: HostRuntimeInput,
  desired: Set<string>,
): HostPluginManageRow {
  const meta = resolveHostPluginCatalogMeta(plugin)
  const injectRequired =
    plugin.inject?.required?.length
      ? plugin.inject.required
      : pluginRequiredServices(plugin)
  return {
    id: plugin.id,
    kind: plugin.kind,
    layer: plugin.layer,
    groupId: meta.groupId,
    groupTitleKey: meta.groupTitleKey!,
    groupOrder: meta.groupOrder,
    order: meta.order,
    parentId: meta.parentId,
    dependsOn: [...(meta.dependsOn ?? [])],
    tier: meta.tier,
    titleKey: plugin.titleKey,
    summaryKey: plugin.summaryKey,
    manageMode: meta.manageMode,
    runtimeStatus: runtimeStatusFor(plugin, input, desired),
    blockingReason: computePluginBlockingReason(plugin, input, desired) ?? undefined,
    fiberState: fiberStateFor(plugin, input),
    provides: [...plugin.provides],
    injectRequired,
    injectOptional: [...(plugin.inject?.optional ?? [])],
    slot: plugin.slot
      ? {
          id: plugin.slot.id,
          role: plugin.slot.role,
          policy: plugin.slot.policy,
        }
      : undefined,
    contributions: [...(plugin.contributions ?? [])],
    hostImpact: deriveHostImpact(plugin),
    settingsLink: meta.settingsPage,
    selectionHintKey: meta.selectionHintKey,
    isSelected: isPluginSelected(plugin, input),
    source: meta.source ?? pluginSource(plugin),
  }
}

export function buildHostPluginManageCatalog(
  input: HostRuntimeInput,
): HostPluginManageRow[] {
  const desired = computeDesiredHostPlugins(input)
  return listRegisteredHostPlugins()
    .filter(isHostPluginCatalogVisible)
    .map((plugin) => buildHostPluginManageRow(plugin, input, desired))
    .sort((a, b) => {
      if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder
      if (a.groupId !== b.groupId) return a.groupId.localeCompare(b.groupId)
      return a.order - b.order
    })
}

function sortNodes(nodes: HostPluginManageNode[]): HostPluginManageNode[] {
  return [...nodes].sort((a, b) => a.row.order - b.row.order)
}

function buildTreeForGroup(
  rows: HostPluginManageRow[],
): HostPluginManageNode[] {
  const visible = rows.filter((r) => r.tier !== 'hidden')
  const byId = new Map(visible.map((row) => [row.id, row]))
  const childMap = new Map<string, HostPluginManageNode[]>()
  const roots: HostPluginManageNode[] = []

  for (const row of visible) {
    const node: HostPluginManageNode = { row, children: [] }
    const parentId = row.parentId
    if (parentId && byId.has(parentId) && parentId !== row.id) {
      const siblings = childMap.get(parentId) ?? []
      siblings.push(node)
      childMap.set(parentId, siblings)
    } else {
      roots.push(node)
    }
  }

  const attachChildren = (node: HostPluginManageNode): HostPluginManageNode => ({
    ...node,
    children: sortNodes(
      (childMap.get(node.row.id) ?? []).map(attachChildren),
    ),
  })

  return sortNodes(roots.map(attachChildren))
}

export function buildHostPluginCatalogSections(
  rows: HostPluginManageRow[],
): HostPluginCatalogSection[] {
  const byGroup = new Map<string, HostPluginManageRow[]>()
  for (const row of rows) {
    if (row.tier === 'hidden') continue
    const list = byGroup.get(row.groupId) ?? []
    list.push(row)
    byGroup.set(row.groupId, list)
  }

  const sections: HostPluginCatalogSection[] = []
  for (const [groupId, groupRows] of byGroup) {
    const sample = groupRows[0]
    if (!sample) continue
    sections.push({
      groupId,
      groupTitleKey: sample.groupTitleKey,
      groupOrder: sample.groupOrder,
      roots: buildTreeForGroup(groupRows),
      primaryCount: groupRows.filter((r) => r.tier === 'primary').length,
      variantCount: groupRows.filter((r) => r.tier === 'variant').length,
    })
  }

  return sections.sort((a, b) => {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder
    return a.groupId.localeCompare(b.groupId)
  })
}

/** @deprecated Use buildHostPluginCatalogSections */
export function hostPluginManageRowsByGroup(
  rows: HostPluginManageRow[],
): Map<HostPluginManageGroup, HostPluginManageRow[]> {
  const map = new Map<HostPluginManageGroup, HostPluginManageRow[]>()
  const legacyGroups: HostPluginManageGroup[] = [
    'core',
    'shell',
    'ai',
    'speech',
    'capability',
    'ui',
    'device',
  ]
  for (const group of legacyGroups) map.set(group, [])
  for (const row of rows) {
    const key = row.groupId as HostPluginManageGroup
    if (map.has(key)) map.get(key)!.push(row)
  }
  return map
}

export function contributionPointLabelKey(
  point: ContributionPointId,
): string {
  return `settings.hostPlugins.contribution.${point}`
}

/** Flatten primary-tier rows from catalog sections (top-level only). */
export function primaryHostPluginRows(
  sections: HostPluginCatalogSection[],
): HostPluginManageRow[] {
  const out: HostPluginManageRow[] = []
  for (const section of sections) {
    for (const node of section.roots) {
      if (node.row.tier === 'primary') out.push(node.row)
    }
  }
  return out
}

/** Collect variant-tier rows across all sections (including nested). */
export function variantHostPluginNodes(
  sections: HostPluginCatalogSection[],
): HostPluginManageNode[] {
  const out: HostPluginManageNode[] = []
  const walk = (nodes: HostPluginManageNode[]) => {
    for (const node of nodes) {
      if (node.row.tier === 'variant') out.push(node)
      if (node.children.length) walk(node.children)
    }
  }
  for (const section of sections) walk(section.roots)
  return out
}
