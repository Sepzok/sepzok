/**
 * Settings drill-down routing from host spaces, catalog meta, and capability grants.
 * No plugin-id prefix tables — only HOST_SPACES / HOST_SLOTS hub contracts.
 */
import type { CapabilityRequest } from '../../types.ts'
import { onlineConnectionSettingsVisible } from '../cloud/shippingServiceUi.ts'
import { catalogMetaForPluginId } from '../capability/hostPluginMeta.ts'
import { getRegisteredHostPlugin } from '../capability/context.ts'
import { resolveHostPluginCatalogMeta } from '../capability/hostPluginMeta.ts'
import { hostSpacesForCapabilityRequest } from '../capability/lightAppCapabilityMap.ts'
import { HOST_SPACES } from '../capability/hostSpaces.generated.ts'
import { HOST_SLOTS } from '../capability/slots.ts'
import { STUDIO_HARNESS_SETTINGS_PAGE } from './settingsPageIds.assembled.ts'
import type { SettingsPage } from '../settingsNav.ts'

const SLOT_HUB_PAGE: Record<string, SettingsPage> = {
  [HOST_SLOTS.uiHome]: 'home-appearance',
  [HOST_SLOTS.uiSkin]: 'appearance',
  [HOST_SLOTS.uiStudioChrome]: 'studio-chrome',
  [HOST_SLOTS.studioSurface]: 'studio-chrome',
  [HOST_SLOTS.speechAsr]: 'modules',
  [HOST_SLOTS.speechTts]: 'modules',
  [HOST_SLOTS.imageGenerate]: 'modules',
  [HOST_SLOTS.visionOcr]: 'modules',
  [HOST_SLOTS.visionDetect]: 'modules',
  [HOST_SLOTS.videoEdit]: 'modules',
  [HOST_SLOTS.chatReply]: 'modules',
  [HOST_SLOTS.decisionEngine]: 'modules',
}

/** Host service / space id → settings page. Exact ids only (no prefix routing). */
const HOST_SPACE_SETTINGS: Record<string, SettingsPage | null> = {
  [HOST_SPACES.accountSession]: 'online-account',
  [HOST_SPACES.cloudApi]: 'online-connection',
  [HOST_SPACES.cloudOfficial]: 'online-connection',
  [HOST_SPACES.cloudSelfhost]: 'online-connection',
  [HOST_SPACES.llmChat]: 'ai',
  [HOST_SPACES.llmLocal]: 'ai',
  [HOST_SPACES.llmOnline]: 'ai',
  [HOST_SPACES.agentRuntime]: 'ai',
  [HOST_SPACES.chatOnDevice]: 'modules',
  [HOST_SPACES.chatReply]: 'modules',
  [HOST_SPACES.imageOnDevice]: 'modules',
  [HOST_SPACES.visionOcr]: 'modules',
  [HOST_SPACES.visionDetect]: 'modules',
  [HOST_SPACES.videoEdit]: 'modules',
  [HOST_SPACES.decisionEngine]: 'modules',
  [HOST_SPACES.speechAsr]: 'modules',
  [HOST_SPACES.speechTts]: 'modules',
  [HOST_SPACES.speechMic]: 'modules',
  [HOST_SPACES.speechIme]: 'keyboard',
  [HOST_SPACES.imePinyin]: 'keyboard',
  [HOST_SPACES.studioHarness]: STUDIO_HARNESS_SETTINGS_PAGE,
  [HOST_SPACES.harnessRules]: 'harness',
  [HOST_SPACES.webSearch]: 'online',
  [HOST_SPACES.uiSkin]: 'appearance',
  [HOST_SPACES.uiHome]: 'home-appearance',
  [HOST_SPACES.uiTabHome]: 'home-appearance',
  [HOST_SPACES.uiStudioChrome]: 'studio-chrome',
  [HOST_SPACES.studioSurface]: 'studio-chrome',
  [HOST_SPACES.draw]: 'appAccess',
  [HOST_SPACES.p3d]: 'appAccess',
  [HOST_SPACES.play]: 'appAccess',
  [HOST_SPACES.voxel]: 'appAccess',
  [HOST_SPACES.http]: 'gateway',
  [HOST_SPACES.mcp]: 'gateway',
  [HOST_SPACES.lightApp]: null,
}

function cloudConnectionOrAccount(): SettingsPage {
  return onlineConnectionSettingsVisible() ? 'online-connection' : 'online-account'
}

function resolveCloudSpaceSettings(page: SettingsPage): SettingsPage {
  if (page === 'online-connection' && !onlineConnectionSettingsVisible()) {
    return 'online-account'
  }
  return page
}

export function settingsPageForHostSpace(
  space: string,
): SettingsPage | null | undefined {
  if (SLOT_HUB_PAGE[space]) return SLOT_HUB_PAGE[space]
  const mapped = HOST_SPACE_SETTINGS[space]
  if (mapped === null) return null
  if (mapped === 'online-connection') return cloudConnectionOrAccount()
  if (mapped !== undefined) return mapped
  return undefined
}

const GRANT_PAGE_RANK: Partial<Record<SettingsPage, number>> = {
  ai: 0,
  modules: 1,
  gateway: 2,
}

/**
 * Grant "去设置" landing. Each connection's host-space list is engine-ordered,
 * first space leads (e.g. sepzok-translate lists chat.ondevice before
 * llm.chat), so a request lands on its primary engine's settings page;
 * AI pages then win over modules pages across distinct requests.
 */
export function settingsPageForCapabilityRequests(
  requests?: { connectionId?: string }[],
): Extract<SettingsPage, 'ai' | 'modules' | 'gateway'> {
  if (!requests?.length) return 'gateway'
  let best: SettingsPage = 'gateway'
  let bestRank = 99
  for (const req of requests) {
    const spaces = hostSpacesForCapabilityRequest(req as CapabilityRequest)
    for (const space of spaces) {
      const page = settingsPageForHostSpace(space)
      if (!page || page === 'keyboard') continue
      const rank = GRANT_PAGE_RANK[page]
      if (rank === undefined) continue
      if (rank < bestRank) {
        bestRank = rank
        best = page
      }
      break
    }
  }
  return best as Extract<SettingsPage, 'ai' | 'modules' | 'gateway'>
}

export function settingsPageForMissingService(serviceId: string): SettingsPage | null {
  const fromSpace = settingsPageForHostSpace(serviceId)
  if (fromSpace !== undefined) return fromSpace
  return 'gateway'
}

export function settingsPageForMissingHostPlugin(
  pluginId: string,
  space?: string,
): SettingsPage | null {
  const reg = getRegisteredHostPlugin(pluginId)
  if (reg) {
    const resolved = resolveHostPluginCatalogMeta(reg)
    if (resolved.settingsPage) {
      return resolveCloudSpaceSettings(resolved.settingsPage)
    }
  }
  const contributed = catalogMetaForPluginId(pluginId)
  if (contributed.settingsPage) {
    return resolveCloudSpaceSettings(contributed.settingsPage)
  }
  if (space) {
    const fromSpace = settingsPageForHostSpace(space)
    if (fromSpace) return fromSpace
  }
  return 'host-plugins'
}