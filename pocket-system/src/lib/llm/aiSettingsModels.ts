import type { ApiSettings, LlmCapabilityId } from '../../types.ts'
import type { ListedAiSource } from '../capability/contributions.ts'
import { effectiveAiTransport } from '../cloud/preferOfficialCloud.ts'
import { adoptOwnAiIfOfficialUnavailable } from './officialCatalog.ts'
import { isByokUiUnlocked } from '../cloud/byokUi.ts'
import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { getServiceProfile, isOfficialAiProviderAvailable } from '../cloud/serviceProfile.ts'
import { onDeviceLocalToolsEnabled } from '../distribution/mode.ts'
import { onDeviceEnginesOn, playerBootOn } from '../capability/query.ts'
import { canUseOnDeviceSetup } from '../ondevice/setupState.ts'
import {
  DEFAULT_BYOK_PROVIDER_ID, findModel, findProvider, isByokHttpProvider,
  ONDEVICE_PROVIDER_ID, POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { aiHubPurposeRows, aiHubSourceProviders, bindAiHubPurpose, type AiHubPurposeRow } from './aiHubPurposes.ts'
import { modelsMatchingCapability } from './configSets.ts'
import { buildDialogueModelPickerGroups } from './dialogueModelPicker.ts'
import { loadOnDeviceLlmPrefs } from './ondevice/prefs.ts'
import { officialCustomizeDialogueBody } from './slotPrefs.ts'

export function availableAiSources(sources: readonly ListedAiSource[]) {
  return sources.filter(({ kind }) => {
    if (kind === 'pocket_official') return officialNetworkAllowed() && getServiceProfile() === 'official'
    if (kind === 'byok') return isByokUiUnlocked()
    return onDeviceEnginesOn() && !playerBootOn() &&
      onDeviceLocalToolsEnabled() && canUseOnDeviceSetup()
  })
}

/** Mirror the Studio writer when a legacy own-key preference overrides an
 * official binding. The preview must never persist this projection. */
export function settingsPurposeRows(settings: ApiSettings, transport = effectiveAiTransport(settings)) {
  const active = settings.aiTransport === 'pocket_proxy' && transport === 'byok'
    ? adoptOwnAiIfOfficialUnavailable(settings, { officialAvailable: false }) : settings
  return aiHubPurposeRows(active, 'standard')
}

export function primaryConnection(settings: ApiSettings) {
  const own = settings.providers.filter(isByokHttpProvider)
  return own.find((p) => p.id === DEFAULT_BYOK_PROVIDER_ID) ?? own[0]
}

export type SettingsModel = {
  providerId: string
  modelId: string
  label: string
  source: 'official' | 'byok' | 'ondevice'
  /** The official pool uses the upstream id only for the preferences API. */
  catalogProviderId?: string
  providerName?: string
  needsDownload?: boolean
}

export function connectionReady(settings: ApiSettings, providerId: string, modelId: string) {
  const provider = findProvider(settings.providers, providerId)
  if (!provider || !isByokHttpProvider(provider)) return false
  const model = findModel(provider, modelId)
  return Boolean(model && provider.apiKey?.trim() && (model.baseUrl?.trim() || provider.baseUrl?.trim()))
}

export function settingsModelOptions(
  settings: ApiSettings,
  capability: LlmCapabilityId,
  sources: readonly ListedAiSource[],
  onDeviceTitle: (id: string) => string,
) {
  const models: SettingsModel[] = []
  if (capability === 'speech_synthesis') return { models, setup: [] as string[], offerLogin: false }
  const setup = new Set<string>()
  const addByok = (providerId: string, modelId: string, label: string) => {
    if (!connectionReady(settings, providerId, modelId)) {
      setup.add(providerId)
      return
    }
    const providerName = findProvider(settings.providers, providerId)?.name
    models.push({ source: 'byok', providerId, modelId, label, providerName })
  }
  const officialReady = isOfficialAiProviderAvailable()
  const offerLogin = !officialReady && sources.some((s) => s.kind === 'pocket_official')
  if (capability === 'text') {
    const groups = buildDialogueModelPickerGroups({ settings, sources, onDeviceTitle })
    for (const group of groups) {
      for (const model of group.models) {
        const { modelId, label, providerId } = model
        if (group.id === 'byok') addByok(providerId, modelId, label)
        else if (group.id === 'official') {
          if (officialReady) models.push({
            source: 'official', providerId: POCKET_OFFICIAL_PROVIDER_ID,
            catalogProviderId: providerId, modelId, label,
          })
        } else models.push({ source: 'ondevice', providerId, modelId, label, needsDownload: model.needsDownload })
      }
    }
  } else {
    const allowed = new Set(aiHubSourceProviders(settings, sources).map((p) => p.id))
    const installed = loadOnDeviceLlmPrefs().installedModelIds
    for (const entry of modelsMatchingCapability(settings, capability)) {
      const { providerId, modelId, label } = entry
      if (!allowed.has(providerId)) continue
      if (providerId === ONDEVICE_PROVIDER_ID) {
        models.push({ source: 'ondevice', providerId, modelId, label: onDeviceTitle(modelId), needsDownload: !installed.includes(modelId) })
      } else if (providerId === POCKET_OFFICIAL_PROVIDER_ID) {
        // Host image generation needs an images endpoint. Chat proxy models have none.
        if (officialReady && capability !== 'image_generation') {
          models.push({ source: 'official', providerId, modelId, label })
        }
      } else addByok(providerId, modelId, label)
    }
  }
  if (sources.some((s) => s.kind === 'byok') && !models.some((m) => m.source === 'byok')) {
    const primary = primaryConnection(settings)
    if (primary && !setup.size) setup.add(primary.id)
  }
  return { models, setup: [...setup], offerLogin: offerLogin && capability !== 'image_generation' }
}

export function sameSettingsModel(row: AiHubPurposeRow, model: SettingsModel) {
  return row.providerId === model.providerId && row.modelId === model.modelId
}

export async function saveSettingsModel(
  capability: LlmCapabilityId,
  model: SettingsModel,
  deps: {
    read: () => ApiSettings
    persist: (settings: ApiSettings) => void
    putOfficial: (body: ReturnType<typeof officialCustomizeDialogueBody>) => Promise<unknown>
  },
) {
  const { providerId, modelId, source } = model
  if (source === 'official' && capability === 'text') {
    if (!model.catalogProviderId) throw new Error('Missing official model provider')
    await deps.putOfficial(officialCustomizeDialogueBody({ providerId: model.catalogProviderId, modelId }))
  }
  // The preferences response can replace the catalog. Do not write a stale snapshot over it.
  const settings = deps.read()
  if (source === 'byok' && !connectionReady(settings, providerId, modelId)) {
    throw new Error('Missing model connection')
  }
  const next = bindAiHubPurpose(settings, capability, providerId, modelId)
  if (next === settings) throw new Error('No default model configuration')
  deps.persist(next)
}
