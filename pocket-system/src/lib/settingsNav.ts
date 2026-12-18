/** Settings drill-down page tree — single source for parent/depth. */

import { onlineConnectionSettingsVisible } from './cloud/shippingServiceUi.ts'
import { findSettingsSection } from './capability/contributions.ts'
import { collectHostRuntimeInput } from './capability/input.ts'
import { SETTINGS_PARENT } from './settingsRegistry.ts'
import { STUDIO_HARNESS_SETTINGS_PAGE } from './settings/settingsPageIds.assembled.ts'
import {
  settingsPageForCapabilityRequests as resolveGrantSettingsPage,
  settingsPageForMissingHostPlugin,
  settingsPageForMissingService,
  settingsPageForHostSpace,
} from './settings/settingsNavRouting.ts'

export type CoreSettingsPage =
  | 'root'
  | 'account-cloud'
  | 'backup'
  | 'personalization'
  | 'ai-input'
  | 'device-connections'
  | 'data-privacy'
  | 'privacy'
  | 'help-feedback'
  | 'about'
  | 'language'
  | 'appearance'
  | 'transition-speed'
  | 'wallpaper'
  | 'icon-plate'
  | 'icon-look'
  | 'create-prefs'
  | 'online'
  | 'online-privacy'
  | 'online-legal'
  | 'online-account'
  | 'online-experience'
  | 'online-uploads'
  | 'online-data'
  | 'online-journal'
  | 'online-webhook'
  | 'online-app-backup'
  | 'online-pair-inbox'
  | 'online-connection'
  | 'online-official-features'
  | 'ai'
  | 'ai-purpose'
  | 'modules'
  | 'modules-item'
  | 'speech'
  | 'speech-input'
  | 'speech-output'
  | 'speech-input-item'
  | 'speech-output-item'
  | 'speech-mic'
  | 'speech-advanced'
  | 'speech-engine'
  | 'speech-emotion-engine'
  | 'keyboard'
  | 'ai-provider'
  | 'ai-provider-model'
  | 'ai-effort'
  | 'ai-effort-cap'
  | 'ai-ondevice'
  | 'ai-ondevice-model'
  | 'ai-ondevice-image'
  | 'ondevice-memory'
  | 'legal-doc'
  | 'appVersion'
  | 'application-update'
  | 'application-update-source'
  | 'application-update-auto'
  | 'connect'
  | 'gateway'
  | 'gateway-pair'
  | 'gateway-mcp'
  | 'gateway-packages'
  | 'gateway-agent'
  | 'gateway-agent-mcp'
  | 'gateway-agent-other'
  | 'gateway-appGrant'
  | 'gateway-audit'
  | 'harness'
  | 'harness-rules'
  | 'harness-sessions'
  | typeof STUDIO_HARNESS_SETTINGS_PAGE
  | 'appAccess'
  | 'developer-hub'
  | 'host-plugins'
  | 'developer'
  | 'developer-sessions'
  | 'developer-session'
  | 'studio-chrome'
  | 'home-appearance'
  | 'archived'
  | 'storage'
  | 'points-manage'
  | 'local-data'
  | 'network-audit'
  | 'credits'
  | 'licenses'
  | 'help'
  | 'help-section'
  | 'help-article'
  // Legacy aliases kept so old navHistory / deep links don't crash
  | 'mode'
  | 'user'
  | 'user-privacy'
  | 'user-account'
  | 'user-diag'
  | 'ai-official'
  | 'ai-byok'
  | 'ai-byok-endpoint'
  | 'ai-byok-cost'
  | 'ai-byok-catalog'
  | 'ai-byok-effort'
  | 'ai-byok-danger'
  | 'diagnostics'
  | 'diagnostics-webhook'
  | 'diagnostics-journal'

/** settings.section contribution ids: `plugin:<pluginId>`, opened under their group hub. */
export type PluginSettingsPage = `plugin:${string}`

export type SettingsPage = CoreSettingsPage | PluginSettingsPage

/** Hub page that lists plugin sections of a given settings.section group. */
const PLUGIN_SECTION_HUB: Partial<Record<string, CoreSettingsPage>> = {
  devices: 'device-connections',
}

export { SETTINGS_PARENT } from './settingsRegistry.ts'

/** Map legacy page ids to current hubs. */
export function canonicalizeSettingsPage(page: SettingsPage): SettingsPage {
  switch (page) {
    case 'connect':
      return 'device-connections'
    case 'online':
      return 'data-privacy'
    case 'help':
    case 'help-section':
    case 'help-article':
    case 'diagnostics':
      return 'help-feedback'
    case 'account-cloud':
    case 'online-official-features':
    case 'user':
    case 'user-account':
      return 'online-account'
    case 'ai-input':
      return 'ai'
    case 'backup':
    case 'archived':
      return 'data-privacy'
    case 'studio-chrome':
      return 'developer-hub'
    case 'user-privacy':
    case 'user-diag':
      return 'data-privacy'
    case 'online-experience':
      return 'online-privacy'
    case 'online-pair-inbox':
    case 'online-connection':
      return onlineConnectionSettingsVisible()
        ? 'online-connection'
        : 'online-account'
    case 'diagnostics-journal':
      return 'online-journal'
    case 'diagnostics-webhook':
      return 'online-webhook'
    case 'mode':
      return 'root'
    case 'ai-official':
    case 'ai-byok':
    case 'ai-byok-endpoint':
    case 'ai-byok-cost':
    case 'ai-byok-catalog':
    case 'ai-byok-danger':
      return 'ai'
    case 'ai-byok-effort':
    case 'ai-effort':
    case 'ai-effort-cap':
      return 'ai'
    case 'speech':
    case 'speech-input':
    case 'speech-output':
    case 'ai-ondevice':
    case 'ai-ondevice-image':
      return 'modules'
    case 'speech-input-item':
    case 'speech-output-item':
    case 'ai-ondevice-model':
      return 'modules-item'
    case 'speech-advanced':
    case 'ondevice-memory':
      return 'modules-item'
    default:
      return page
  }
}

const ALL_PAGES = new Set<string>([
  'root',
  ...Object.keys(SETTINGS_PARENT),
])

const LEGACY_SETTINGS_PAGE_ALIASES = new Set<string>([
  'speech',
  'speech-input',
  'speech-output',
  'speech-input-item',
  'speech-output-item',
  'speech-advanced',
])

export function isSettingsPage(value: unknown): value is SettingsPage {
  if (typeof value !== 'string') return false
  if (ALL_PAGES.has(value)) return true
  if (LEGACY_SETTINGS_PAGE_ALIASES.has(value)) return true
  return (
    value.startsWith('plugin:') &&
    findSettingsSection(value, collectHostRuntimeInput()) !== null
  )
}

export function settingsParent(page: SettingsPage): SettingsPage {
  if (page === 'root') return 'root'
  const canonical = canonicalizeSettingsPage(page)
  if (canonical !== page) return settingsParent(canonical)
  if (page.startsWith('plugin:')) {
    const section = findSettingsSection(page, collectHostRuntimeInput())
    if (!section) return 'root'
    return PLUGIN_SECTION_HUB[section.group] ?? 'root'
  }
  return (SETTINGS_PARENT as Partial<Record<string, SettingsPage>>)[page] ?? 'root'
}

/** True when this page lives under 开发者选项, including the hub itself. */
export function isDeveloperSettingsPage(page: SettingsPage): boolean {
  let cur = canonicalizeSettingsPage(page)
  const seen = new Set<SettingsPage>()
  while (cur !== 'root') {
    if (cur === 'developer-hub') return true
    if (seen.has(cur)) return false
    seen.add(cur)
    cur = settingsParent(cur)
  }
  return false
}

/**
 * One-level back target for a settings page.
 * `null` means already at root (leave settings to the previous app view).
 */
export function peelSettingsPage(page: SettingsPage): SettingsPage | null {
  const cur = canonicalizeSettingsPage(page)
  if (cur === 'root') return null
  return settingsParent(cur)
}

/**
 * How to move History when drilling settings.
 * Push only for a direct child — depth compare wrongly pushed
 * `online-webhook` (under developer-hub) on top of unrelated deep pages.
 */
export function settingsHistoryMode(
  from: SettingsPage,
  to: SettingsPage,
): 'push' | 'replace' | 'noop' {
  const a = canonicalizeSettingsPage(from)
  const b = canonicalizeSettingsPage(to)
  if (a === b) return 'noop'
  if (settingsParent(b) === a) return 'push'
  // Skip-level (root → 帮助与反馈) must still push so back does not leave settings.
  if (settingsDepth(b) > settingsDepth(a)) return 'push'
  return 'replace'
}

/** Grant-prompt “去设置” landing from official connection → host space map. */
export function settingsPageForCapabilityRequests(
  requests?: { connectionId?: string }[],
): Extract<SettingsPage, 'ai' | 'ai-ondevice' | 'gateway' | 'speech' | 'modules'> {
  return resolveGrantSettingsPage(requests)
}

/** Host plugin reconcile blocking → settings subpage for “去修复”. */
export function settingsPageForBlockingReason(
  reason: import('./capability/reconcile.ts').HostPluginBlockingReason,
): SettingsPage | null {
  switch (reason.kind) {
    case 'missing_grant':
      return settingsPageForCapabilityRequests([
        { connectionId: reason.connectionId },
      ])
    case 'missing_service':
      return settingsPageForMissingService(reason.serviceId)
    case 'missing_host_plugin':
      return settingsPageForMissingHostPlugin(reason.pluginId, reason.space)
    case 'exclusive_blocked':
      return settingsPageForExclusiveSpace(reason.space)
    case 'toggle_off':
    case 'not_ready':
    case 'ready_but_not_desired':
    case 'runtime_inactive':
      return null
    default:
      return null
  }
}

function settingsPageForExclusiveSpace(space: string): SettingsPage {
  return settingsPageForHostSpace(space) ?? 'host-plugins'
}

export function settingsDepth(page: SettingsPage): number {
  let depth = 0
  let cur: SettingsPage = page
  const seen = new Set<SettingsPage>()
  while (cur !== 'root') {
    if (seen.has(cur)) return depth
    seen.add(cur)
    depth += 1
    cur = settingsParent(cur)
  }
  return depth
}
