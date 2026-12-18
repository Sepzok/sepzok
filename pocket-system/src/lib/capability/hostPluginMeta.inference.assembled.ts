import type { HostPluginDefinition } from './context.ts'
import type { HostPluginCatalogMeta, HostPluginCatalogTier, HostPluginManageMode } from './hostPluginMeta.ts'
import type { SettingsPage } from '../settingsNav.ts'
import { getPluginCatalogMeta } from './pluginCatalogRegistry.ts'
import { HOST_SPACES } from './hostSpaces.generated.ts'

const DEFAULT_GROUP_ORDER = 999

export function inferredGroupId(plugin: HostPluginDefinition): string {
  if (plugin.kind === 'light-app-instance') return 'light-apps'
  if (plugin.kind === 'shell-tab' || plugin.kind === 'shell-nav') return 'shell'
  if (
    plugin.kind === 'llm-provider' ||
    plugin.kind === 'cloud-api' ||
    plugin.id === 'account'
  ) {
    return 'ai'
  }
  if (plugin.kind === 'speech-io') return 'speech'
  if (
    plugin.kind === 'home' ||
    plugin.kind === 'skin' ||
    plugin.kind === 'studio-chrome'
  ) {
    return 'ui'
  }
  if (
    plugin.kind === 'device-io' ||
    plugin.kind === 'notify' ||
    plugin.kind === 'share'
  ) {
    return 'device'
  }
  if (
    plugin.kind === 'capability' &&
    (plugin.space === 'studio.harness' || plugin.slot?.id === 'studio.harness')
  ) {
    return 'core'
  }
  if (plugin.kind === 'capability' && plugin.space?.startsWith('runtime.')) {
    return 'core'
  }
  return 'capability'
}

export function inferredManageMode(plugin: HostPluginDefinition): HostPluginManageMode {
  if (plugin.hostUserToggle) return 'toggle'
  if (
    plugin.kind === 'home' ||
    plugin.kind === 'skin' ||
    plugin.kind === 'studio-chrome'
  ) {
    return 'selection'
  }
  if (
    plugin.id === 'account' ||
    plugin.id === 'web-search' ||
    plugin.id === 'cloud-official' ||
    plugin.id === 'cloud-selfhost'
  ) {
    return 'conditional'
  }
  return 'core'
}

export function inferredTier(plugin: HostPluginDefinition): HostPluginCatalogTier {
  if (plugin.catalog?.tier) return plugin.catalog.tier
  if (plugin.kind === 'home' && plugin.id !== 'home-in-use') return 'variant'
  if (plugin.kind === 'skin') return 'variant'
  return 'primary'
}

export function inferredSettingsPage(
  plugin: HostPluginDefinition,
): SettingsPage | undefined {
  const contributed = getPluginCatalogMeta(plugin.id)?.settingsPage
  if (contributed) return contributed
  if (plugin.kind === 'home') return 'home-appearance'
  if (plugin.kind === 'skin') return 'appearance'
  if (plugin.kind === 'studio-chrome') return 'studio-chrome'
  if (plugin.id === 'account') return 'online-account'
  if (plugin.id === 'cloud-official' || plugin.id === 'cloud-selfhost') {
    return 'online-connection'
  }
  if (plugin.id === 'web-search') return 'online'
  if (plugin.space === HOST_SPACES.studioHarness) return 'studio-harness'
  if (plugin.space === HOST_SPACES.harnessRules) return 'harness'
  return plugin.catalog?.settingsPage
}

export function inferredSelectionHintKey(
  plugin: HostPluginDefinition,
): string | undefined {
  if (plugin.kind === 'home') return 'settings.hostPlugins.manage.home'
  if (plugin.kind === 'skin') return 'settings.hostPlugins.manage.skin'
  if (plugin.kind === 'studio-chrome') {
    return 'settings.hostPlugins.manage.studioChrome'
  }
  return undefined
}

export function inferCatalogMeta(plugin: HostPluginDefinition): HostPluginCatalogMeta {
  const groupId = inferredGroupId(plugin)
  return {
    groupId,
    groupOrder: DEFAULT_GROUP_ORDER,
    order: 500,
    manageMode: inferredManageMode(plugin),
    tier: inferredTier(plugin),
    settingsPage: inferredSettingsPage(plugin),
    selectionHintKey: inferredSelectionHintKey(plugin),
  }
}