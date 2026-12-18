import type { HostRuntimeInput } from '../capability/context.ts'
import {
  findSettingsPageBody,
  listContributions,
  listRegisteredOnDeviceEngines,
  modulesHubSettingsPageIds,
} from '../capability/contributions.ts'
import { listCapabilityModules } from '../capability/modules/index.ts'
import { onDeviceEnginesOn, playerBootOn } from '../capability/query.ts'
import type { SettingsPage } from '../settingsNav.ts'

/** Settings pages whose nav row comes only from `settings.nav`, not the static registry. */
export const PLUGIN_NAV_GATED_PAGE_IDS = new Set<SettingsPage>([
  'keyboard',
  'gateway',
  'storage',
  'modules',
  'points-manage',
])

const GATEWAY_PAGE_PREFIX = 'gateway'

export function settingsNavTargetContributed(
  targetPage: SettingsPage,
  input: HostRuntimeInput,
): boolean {
  for (const parent of [
    'developer-hub',
    'root',
    'modules',
    'gateway',
    'online-account',
    'account-cloud',
    'data-privacy',
  ] as const) {
    const rows = listContributions('settings.nav', { input, parent })
    if (rows.some((row) => row.settingsNav?.targetPage === targetPage)) return true
  }
  return false
}

export function modulesSettingsEntryAvailable(input: HostRuntimeInput): boolean {
  return (
    settingsNavTargetContributed('modules', input) &&
    modulesSettingsHubVisible(input)
  )
}

export function modulesSettingsHubVisible(input: HostRuntimeInput): boolean {
  if (listCapabilityModules().length > 0) return true
  // Engines only make the hub visible when CapabilityModulesPanel would
  // actually render them (engines on, not player boot). Otherwise the entry
  // opens an empty shell — hide it per the plugin mechanism instead.
  if (
    onDeviceEnginesOn() &&
    !playerBootOn() &&
    listRegisteredOnDeviceEngines().length > 0
  )
    return true
  for (const page of modulesHubSettingsPageIds(input)) {
    if (findSettingsPageBody(page, input) !== null) return true
  }
  return false
}

function isGatewaySettingsPage(page: SettingsPage): boolean {
  return page === 'gateway' || page.startsWith(GATEWAY_PAGE_PREFIX)
}

export function pluginGatedSettingsRouteVisible(
  id: SettingsPage,
  input: HostRuntimeInput,
): boolean {
  if (PLUGIN_NAV_GATED_PAGE_IDS.has(id)) {
    if (id === 'modules') {
      return (
        settingsNavTargetContributed('modules', input) &&
        modulesSettingsHubVisible(input)
      )
    }
    return settingsNavTargetContributed(id, input)
  }
  if (isGatewaySettingsPage(id)) {
    return settingsNavTargetContributed('gateway', input)
  }
  const modulesHubPages = modulesHubSettingsPageIds(input)
  if (!modulesHubPages.has(id)) return true
  if (!settingsNavTargetContributed('modules', input)) return false
  if (!modulesSettingsHubVisible(input)) return false
  if (findSettingsPageBody(id, input) !== null) return true
  return (
    id === 'modules-item' ||
    id === 'ai-ondevice' ||
    id === 'ai-ondevice-model' ||
    id === 'ai-ondevice-image' ||
    id === 'ondevice-memory'
  )
}

function developerSubtreePage(page: SettingsPage): boolean {
  if (page === 'developer-hub' || page === 'keyboard') return true
  return isGatewaySettingsPage(page)
}

export function settingsRedirectForHiddenPage(
  page: SettingsPage,
  input: HostRuntimeInput,
): SettingsPage | null {
  if (PLUGIN_NAV_GATED_PAGE_IDS.has(page) || isGatewaySettingsPage(page)) {
    if (pluginGatedSettingsRouteVisible(page, input)) return null
    if (page === 'storage') return 'data-privacy'
    if (page === 'points-manage') return 'root'
    if (page === 'modules') return 'root'
    return developerSubtreePage(page) ? 'developer-hub' : 'root'
  }
  if (modulesHubSettingsPageIds(input).has(page) && !modulesSettingsHubVisible(input)) {
    return 'root'
  }
  if (
    modulesHubSettingsPageIds(input).has(page) &&
    findSettingsPageBody(page, input) !== null &&
    !pluginGatedSettingsRouteVisible(page, input)
  ) {
    return modulesSettingsHubVisible(input) ? 'modules' : 'root'
  }
  if (
    modulesHubSettingsPageIds(input).has(page) &&
    findSettingsPageBody(page, input) === null &&
    !pluginGatedSettingsRouteVisible(page, input)
  ) {
    return modulesSettingsHubVisible(input) ? 'modules' : 'root'
  }
  return null
}