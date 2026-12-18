/**
 * Host plugin catalog metadata — classification, hierarchy, and dependencies
 * declared on each plugin definition (with inference fallbacks).
 */
import type { SettingsPage } from '../settingsNav.ts'
import type { HostPluginDefinition } from './context.ts'
import { getPluginCatalogMeta } from './pluginCatalogRegistry.ts'
import { OFFICIAL_PLUGIN_CATALOG } from './hostPluginMeta.catalog.assembled.ts'

export { OFFICIAL_PLUGIN_CATALOG } from './hostPluginMeta.catalog.assembled.ts'

export type HostPluginCatalogTier = 'primary' | 'variant' | 'hidden'

export type HostPluginManageMode = 'toggle' | 'selection' | 'conditional' | 'core'

/** Settings catalog metadata; plugins may override any field. */
export type HostPluginCatalogMeta = {
  /** Category id — plugins sharing a groupId render in one section. */
  groupId: string
  /** i18n key; default `settings.hostPlugins.group.{groupId}` */
  groupTitleKey?: string
  /** Sort order within the group (lower first). */
  order?: number
  /** Sort order of the group section (lower first). */
  groupOrder?: number
  /** Parent plugin id for hierarchical display. */
  parentId?: string
  /** Plugin-id dependencies (shown in UI; runtime still uses inject/requires). */
  dependsOn?: string[]
  /** How the user can manage enablement. */
  manageMode?: HostPluginManageMode
  /** primary = main list; variant = collapsed alternatives; hidden = omit from UI. */
  tier?: HostPluginCatalogTier
  /** Related settings drill-down page. */
  settingsPage?: SettingsPage
  /** i18n hint when manageMode is selection. */
  selectionHintKey?: string
  /** Higher wins exclusive space conflicts (tie-break: plugin id). Default 0. */
  exclusivePriority?: number
  /** Catalog origin badge. */
  source?: 'official' | 'gateway' | 'runtime' | 'disabled'
}

export type ResolvedHostPluginCatalogMeta = Required<
  Pick<
    HostPluginCatalogMeta,
    'groupId' | 'order' | 'groupOrder' | 'manageMode' | 'tier'
  >
> &
  HostPluginCatalogMeta

const DEFAULT_GROUP_ORDER = 999

import { inferCatalogMeta } from './hostPluginMeta.inference.assembled.ts'

export function catalogMetaForPluginId(
  id: string,
  overrides?: HostPluginCatalogMeta,
): HostPluginCatalogMeta {
  const base = {
    ...(OFFICIAL_PLUGIN_CATALOG[id] ?? {}),
    ...(getPluginCatalogMeta(id) ?? {}),
  }
  return { ...base, ...overrides }
}

export function catalogMetaForHomePreset(
  _presetId: string,
  index: number,
): HostPluginCatalogMeta {
  return {
    groupId: 'ui',
    groupOrder: 50,
    order: 100 + index,
    parentId: 'home-in-use',
    tier: 'variant',
    manageMode: 'selection',
    settingsPage: 'home-appearance',
    selectionHintKey: 'settings.hostPlugins.manage.home',
  }
}

export function catalogMetaForSkin(index: number): HostPluginCatalogMeta {
  return {
    groupId: 'ui',
    groupOrder: 50,
    order: 200 + index,
    parentId: 'home-in-use',
    tier: 'variant',
    manageMode: 'selection',
    settingsPage: 'appearance',
    selectionHintKey: 'settings.hostPlugins.manage.skin',
  }
}

export function catalogMetaForUserSkin(): HostPluginCatalogMeta {
  return {
    groupId: 'ui',
    groupOrder: 50,
    order: 280,
    parentId: 'home-in-use',
    tier: 'variant',
    manageMode: 'selection',
    settingsPage: 'appearance',
    selectionHintKey: 'settings.hostPlugins.manage.skin',
  }
}

/** Merge official map → plugin.catalog → kind/id inference. */
export function resolveHostPluginCatalogMeta(
  plugin: HostPluginDefinition,
): ResolvedHostPluginCatalogMeta {
  const official: Partial<HostPluginCatalogMeta> =
    OFFICIAL_PLUGIN_CATALOG[plugin.id] ?? {}
  const contributed: Partial<HostPluginCatalogMeta> =
    getPluginCatalogMeta(plugin.id) ?? {}
  const declared: Partial<HostPluginCatalogMeta> = plugin.catalog ?? {}
  const inferred = inferCatalogMeta(plugin)
  const merged: HostPluginCatalogMeta = {
    ...inferred,
    ...official,
    ...contributed,
    ...declared,
    dependsOn:
      declared.dependsOn ??
      contributed.dependsOn ??
      official.dependsOn ??
      inferred.dependsOn,
  }
  return {
    ...merged,
    groupId: merged.groupId,
    order: merged.order ?? 500,
    groupOrder: merged.groupOrder ?? DEFAULT_GROUP_ORDER,
    manageMode: merged.manageMode ?? 'core',
    tier: merged.tier ?? 'primary',
    groupTitleKey:
      merged.groupTitleKey ?? `settings.hostPlugins.group.${merged.groupId}`,
  }
}

export function defaultGroupTitleKey(groupId: string): string {
  return `settings.hostPlugins.group.${groupId}`
}
