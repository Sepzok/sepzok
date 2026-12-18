/**
 * Settings AI hub: dialogue model sheet groups from registered ai.source rows.
 */
import type { SettingsPage } from '../settingsNav.ts'
import type { ListedAiSource, AiSourceKind } from '../capability/contributions.ts'
import { isByokUiUnlocked } from '../cloud/byokUi.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import {
  getServiceProfile,
  isOfficialAiProviderAvailable,
} from '../cloud/serviceProfile.ts'
import { onDeviceLocalToolsEnabled } from '../distribution/mode.ts'
import { canUseOnDeviceSetup } from '../ondevice/setupState.ts'
import { aiChannelOrder } from '../cloud/preferOfficialCloud.ts'
import type { ApiSettings } from '../../types.ts'
import {
  DEFAULT_BYOK_PROVIDER_ID,
  findProvider,
  isByokHttpProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { aiHubPurposeRows } from './aiHubPurposes.ts'
import { TEXT_EFFORT_TIERS } from './configSets.ts'
import { getCachedOfficialCatalog } from './officialCatalog.ts'
import { loadOnDeviceLlmPrefs } from './ondevice/prefs.ts'
import { onDeviceEnginesOn, playerBootOn } from '../capability/query.ts'
import { resolveTextSlotLabel, studioWriteTier } from './slotPrefs.ts'
import {
  buildStudioComposerModelGroups,
  type StudioComposerModelGroupDraft,
  type StudioComposerModelGroupId,
} from './studioModelGroups.ts'
import { ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'

const GROUP_SOURCE_KIND: Record<StudioComposerModelGroupId, AiSourceKind> = {
  official: 'pocket_official',
  byok: 'byok',
  ondevice: 'ondevice',
}

export type DialoguePickerNavigateTarget = {
  page: SettingsPage
  providerId?: string
}

export type DialogueModelPickerGroupView = {
  id: StudioComposerModelGroupId
  titleKey: string
  models: StudioComposerModelGroupDraft['models']
  setup?: {
    titleKey: string
    target: DialoguePickerNavigateTarget
  }
}

export function titleKeyForRegisteredAiSource(
  sources: readonly ListedAiSource[],
  kind: AiSourceKind,
): string | null {
  for (const row of sources) {
    if (row.kind === kind) return row.titleKey
  }
  return null
}

function primaryByokId(settings: ApiSettings): string | undefined {
  const primary = findProvider(settings.providers, DEFAULT_BYOK_PROVIDER_ID)
  if (primary && isByokHttpProvider(primary)) return primary.id
  const any = settings.providers.find((p) => isByokHttpProvider(p))
  return any?.id
}

function setupForEmptyGroup(
  groupId: StudioComposerModelGroupId,
  settings: ApiSettings,
  includeOnDevice: boolean,
): DialogueModelPickerGroupView['setup'] | undefined {
  if (groupId === 'official') {
    return {
      titleKey: 'settings.ai.dialogueModel.setupOfficial',
      target: { page: 'online-account' },
    }
  }
  if (groupId === 'byok') {
    const providerId = primaryByokId(settings)
    if (!providerId) {
      return {
        titleKey: 'settings.ai.dialogueModel.setupByok',
        target: { page: 'ai-provider', providerId: DEFAULT_BYOK_PROVIDER_ID },
      }
    }
    return {
      titleKey: 'settings.ai.dialogueModel.setupByok',
      target: { page: 'ai-provider', providerId },
    }
  }
  if (groupId === 'ondevice' && includeOnDevice) {
    return {
      titleKey: 'settings.ai.dialogueModel.setupOnDevice',
      target: { page: 'speech' },
    }
  }
  return undefined
}

export function buildDialogueModelPickerGroups(opts: {
  settings: ApiSettings
  sources: readonly ListedAiSource[]
  onDeviceTitle: (modelId: string) => string
}): DialogueModelPickerGroupView[] {
  const registered = new Set(opts.sources.map((row) => row.kind))
  const catalog = getCachedOfficialCatalog()
  const includeOnDevice =
    onDeviceEnginesOn() &&
    !playerBootOn() &&
    onDeviceLocalToolsEnabled() &&
    canUseOnDeviceSetup()
  const built = buildStudioComposerModelGroups({
    settings: opts.settings,
    catalog,
    writeTier: studioWriteTier('standard'),
    installedModelIds: loadOnDeviceLlmPrefs().installedModelIds,
    onDeviceOnly: false,
    includeOfficial: isOfficialAiProviderAvailable(),
    includeByok: isByokUiUnlocked(),
    includeOnDevice,
    onDeviceTitle: opts.onDeviceTitle,
    sources: opts.sources,
  })
  const byId = new Map(built.map((group) => [group.id, group]))
  const out: DialogueModelPickerGroupView[] = []

  for (const id of aiChannelOrder()) {
    const kind = GROUP_SOURCE_KIND[id]
    if (!registered.has(kind)) continue
    const titleKey = titleKeyForRegisteredAiSource(opts.sources, kind)
    if (!titleKey) continue
    const group = byId.get(id)
    if (group?.models.length) {
      out.push({ id, titleKey, models: group.models })
      continue
    }
    const setup = setupForEmptyGroup(id, opts.settings, includeOnDevice)
    if (setup) out.push({ id, titleKey, models: [], setup })
  }
  return out
}

/**
 * Official chat binding on an official-profile build, but no Sepzok session.
 * Preview must not look usable; the row asks to sign in before account.
 */
export function dialogueModelNeedsAccount(
  settings: ApiSettings,
  opts?: { hasSession?: boolean; officialProfile?: boolean },
): boolean {
  const row = aiHubPurposeRows(settings).find((item) => item.capability === 'text')
  if (!row?.providerId || row.providerId !== POCKET_OFFICIAL_PROVIDER_ID) {
    return false
  }
  const officialProfile =
    opts?.officialProfile ?? getServiceProfile() === 'official'
  if (!officialProfile) return false
  const hasSession =
    opts?.hasSession ?? Boolean(getCloudSessionToken())
  return !hasSession
}

export function dialogueModelHubPreview(
  settings: ApiSettings,
  sources: readonly ListedAiSource[],
  t: (key: string, params?: Record<string, string>) => string,
  onDeviceTitle: (modelId: string) => string,
  opts?: { hasSession?: boolean; officialProfile?: boolean },
): string {
  if (dialogueModelNeedsAccount(settings, opts)) {
    return t('settings.ai.dialogueModel.needLogin')
  }
  const row = aiHubPurposeRows(settings).find((item) => item.capability === 'text')
  if (!row || row.unavailable) {
    return t('settings.ai.provider.unavailable')
  }
  if (!row.providerId || !row.modelId) {
    return t('settings.ai.hub.purposeUnset')
  }
  const modelLabel = resolveTextSlotLabel({
    settings,
    binding: { providerId: row.providerId, modelId: row.modelId },
    catalog: row.providerId === POCKET_OFFICIAL_PROVIDER_ID ? getCachedOfficialCatalog() : null,
    tier: TEXT_EFFORT_TIERS[0],
    onDeviceTitle,
  })
  const provider = findProvider(settings.providers, row.providerId)
  let channel = row.providerName || provider?.name || ''
  if (row.providerId === POCKET_OFFICIAL_PROVIDER_ID) {
    const key = titleKeyForRegisteredAiSource(sources, 'pocket_official')
    if (key) channel = t(key)
  } else if (row.providerId === ONDEVICE_PROVIDER_ID) {
    const key = titleKeyForRegisteredAiSource(sources, 'ondevice')
    if (key) channel = t(key)
  } else if (provider && isByokHttpProvider(provider)) {
    const key = titleKeyForRegisteredAiSource(sources, 'byok')
    channel = provider.name?.trim() || (key ? t(key) : channel)
  }
  if (!channel.trim() || !modelLabel.trim()) {
    return modelLabel.trim() || channel.trim() || t('settings.ai.hub.purposeUnset')
  }
  return t('settings.ai.dialogueModel.preview', {
    channel: channel.trim(),
    model: modelLabel.trim(),
  })
}