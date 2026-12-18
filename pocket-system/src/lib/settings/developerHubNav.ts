import type { HostRuntimeInput } from '../capability/context.ts'
import { listContributions } from '../capability/contributions.ts'
import type { SettingsPage } from '../settingsNav.ts'
import {
  PLUGIN_NAV_GATED_PAGE_IDS,
  pluginGatedSettingsRouteVisible,
} from './pluginNavVisibility.ts'
import {
  settingsRegistryChildren,
  settingsRegistryRoute,
  type DeveloperHubGroupTag,
  type SettingsRouteDefinition,
} from '../settingsRegistry.ts'

export type { DeveloperHubGroupTag } from '../settingsRegistry.ts'

export const DEVELOPER_HUB_GROUP_TAGS = ['debug', 'studio', 'local'] as const satisfies readonly DeveloperHubGroupTag[]

const DEVELOPER_HUB_GROUP_TITLE_KEYS: Record<DeveloperHubGroupTag, string> = {
  debug: 'settings.developerHub.group.debug',
  studio: 'settings.developerHub.group.create',
  local: 'settings.developerHub.group.local',
}

export function developerHubGroupTitleKey(tag: DeveloperHubGroupTag): string {
  return DEVELOPER_HUB_GROUP_TITLE_KEYS[tag]
}

export function isDeveloperHubGroupTag(value: string): value is DeveloperHubGroupTag {
  return (DEVELOPER_HUB_GROUP_TAGS as readonly string[]).includes(value)
}

export type DeveloperHubNavSource = 'registry' | 'contribution'

export type DeveloperHubNavEntry = {
  pageId: SettingsPage
  groupTag: DeveloperHubGroupTag
  source: DeveloperHubNavSource
  order: number
}

function registryOrderIndex(id: SettingsPage): number {
  const children = settingsRegistryChildren('developer-hub')
  const idx = children.findIndex((row) => row.id === id)
  return idx >= 0 ? idx : 999
}

function developerHubSeenRegistryTargets(): Set<SettingsPage> {
  return new Set(
    settingsRegistryChildren('developer-hub')
      .map((item) => item.id)
      .filter((id) => !PLUGIN_NAV_GATED_PAGE_IDS.has(id)),
  )
}

function registryDeveloperHubEntries(
  isRouteVisible: (id: SettingsPage) => boolean,
): DeveloperHubNavEntry[] {
  const entries: DeveloperHubNavEntry[] = []
  for (const item of settingsRegistryChildren('developer-hub')) {
    if (!item.titleKey || !item.developerHubGroup) continue
    if (!isRouteVisible(item.id)) continue
    entries.push({
      pageId: item.id,
      groupTag: item.developerHubGroup,
      source: 'registry',
      order: registryOrderIndex(item.id),
    })
  }
  return entries
}

function contributedDeveloperHubEntries(
  input: HostRuntimeInput,
  isRouteVisible: (id: SettingsPage) => boolean,
): DeveloperHubNavEntry[] {
  const seen = developerHubSeenRegistryTargets()
  const entries: DeveloperHubNavEntry[] = []
  for (const contribution of listContributions('settings.nav', {
    input,
    parent: 'developer-hub',
  })) {
    const nav = contribution.settingsNav
    if (!nav?.groupTag || seen.has(nav.targetPage)) continue
    if (!isRouteVisible(nav.targetPage)) continue
    seen.add(nav.targetPage)
    entries.push({
      pageId: nav.targetPage,
      groupTag: nav.groupTag,
      source: 'contribution',
      order: contribution.order ?? 100,
    })
  }
  return entries
}

export function listDeveloperHubNavEntries(
  input: HostRuntimeInput,
  isRouteVisible: (id: SettingsPage) => boolean,
): readonly DeveloperHubNavEntry[] {
  const merged = [
    ...registryDeveloperHubEntries(isRouteVisible),
    ...contributedDeveloperHubEntries(input, isRouteVisible),
  ]
  merged.sort((a, b) => {
    const groupCmp =
      DEVELOPER_HUB_GROUP_TAGS.indexOf(a.groupTag) -
      DEVELOPER_HUB_GROUP_TAGS.indexOf(b.groupTag)
    if (groupCmp !== 0) return groupCmp
    if (a.source !== b.source) {
      return a.source === 'registry' ? -1 : 1
    }
    return a.order - b.order
  })
  return merged
}

export function developerHubNavIdsByGroup(
  input: HostRuntimeInput,
  isRouteVisible: (id: SettingsPage) => boolean,
): Record<DeveloperHubGroupTag, SettingsPage[]> {
  const buckets = Object.fromEntries(
    DEVELOPER_HUB_GROUP_TAGS.map((tag) => [tag, [] as SettingsPage[]]),
  ) as Record<DeveloperHubGroupTag, SettingsPage[]>
  for (const entry of listDeveloperHubNavEntries(input, isRouteVisible)) {
    buckets[entry.groupTag].push(entry.pageId)
  }
  return buckets
}

export function developerHubRegistryRoutesMissingGroup(): SettingsRouteDefinition[] {
  return settingsRegistryChildren('developer-hub').filter(
    (item) => item.titleKey && !item.developerHubGroup,
  )
}

export function developerHubNavContributionMissingGroup(
  input: HostRuntimeInput,
): string[] {
  const seen = developerHubSeenRegistryTargets()
  const missing: string[] = []
  for (const contribution of listContributions('settings.nav', {
    input,
    parent: 'developer-hub',
  })) {
    const nav = contribution.settingsNav
    if (!nav || seen.has(nav.targetPage)) continue
    if (!nav.groupTag) {
      missing.push(`${contribution.pluginId}:${contribution.id}`)
    }
  }
  return missing
}

/** Default visibility when the hub is already on screen. */
export function defaultDeveloperHubRouteVisible(
  id: SettingsPage,
  input: HostRuntimeInput,
): boolean {
  if (PLUGIN_NAV_GATED_PAGE_IDS.has(id)) {
    return pluginGatedSettingsRouteVisible(id, input)
  }
  const route = settingsRegistryRoute(id)
  if (route?.parent === 'developer-hub' && !route.titleKey) {
    return pluginGatedSettingsRouteVisible(id, input)
  }
  return true
}