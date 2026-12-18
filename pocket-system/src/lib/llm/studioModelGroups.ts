/**
 * Studio composer model groups: official / BYOK / on-device stay partitioned.
 * A leaked catalog row or local provider list must not appear in another tab.
 */
import { isByokHttpProviderKind } from './protocolWireRegistry.ts'
import { aiChannelOrder } from '../cloud/preferOfficialCloud.ts'
import type { ApiSettings, EffortModelTier } from '../../types'
import type {
  AiSourceKind,
  ListedAiSource,
} from '../capability/contributions.ts'
import {
  findProvider,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { isStudioOnDeviceModel, ONDEVICE_MODELS } from './ondevice/catalog.ts'
import { isOnDeviceModelId } from './ondevice/ids.ts'
import {
  adoptOwnAiIfOfficialUnavailable,
  type OfficialLlmCatalog,
} from './officialCatalog.ts'
import { localModelsForSlot, officialMobilePool } from './slotPrefs.ts'

export type StudioComposerModelGroupId = 'official' | 'byok' | 'ondevice'

export type StudioComposerModelDraft = {
  id: string
  providerId: string
  modelId: string
  label: string
  selected: boolean
  needsDownload: boolean
}

export type StudioComposerModelGroupDraft = {
  id: StudioComposerModelGroupId
  models: StudioComposerModelDraft[]
}

export function isOnlineOfficialPoolEntry(entry: {
  providerId: string
  modelId: string
}): boolean {
  if (entry.providerId === ONDEVICE_PROVIDER_ID) return false
  if (isOnDeviceModelId(entry.modelId)) return false
  return true
}

function currentBindingKey(
  settings: ApiSettings,
  writeTier: EffortModelTier,
): string {
  const current = settings.effortBindings?.[writeTier]
  return current?.providerId && current?.modelId
    ? `${current.providerId}/${current.modelId}`
    : ''
}

function officialGroup(
  catalog: OfficialLlmCatalog | null | undefined,
  currentKey: string,
): StudioComposerModelGroupDraft | null {
  const models = officialMobilePool(catalog)
    .filter(isOnlineOfficialPoolEntry)
    .map((entry) => ({
      id: `${entry.providerId}/${entry.modelId}`,
      providerId: entry.providerId,
      modelId: entry.modelId,
      label: entry.label || entry.modelId,
      selected: currentKey === `${POCKET_OFFICIAL_PROVIDER_ID}/${entry.modelId}`,
      needsDownload: false,
    }))
  if (!models.length) return null
  return { id: 'official', models }
}

function byokGroup(
  settings: ApiSettings,
  currentKey: string,
): StudioComposerModelGroupDraft | null {
  const models = localModelsForSlot(settings, 'text')
    .filter((entry) => {
      if (entry.providerId === ONDEVICE_PROVIDER_ID) return false
      if (entry.providerId === POCKET_OFFICIAL_PROVIDER_ID) return false
      if (isOnDeviceModelId(entry.modelId)) return false
      const provider = findProvider(settings.providers, entry.providerId)
      return (
        isByokHttpProviderKind(provider?.kind)
      )
    })
    .map((entry) => ({
      id: `${entry.providerId}/${entry.modelId}`,
      providerId: entry.providerId,
      modelId: entry.modelId,
      label: entry.label,
      selected: currentKey === `${entry.providerId}/${entry.modelId}`,
      needsDownload: false,
    }))
  if (!models.length) return null
  return { id: 'byok', models }
}

function onDeviceGroup(
  installed: Set<string>,
  currentKey: string,
  onDeviceTitle: (modelId: string) => string,
): StudioComposerModelGroupDraft | null {
  const models = ONDEVICE_MODELS.filter((entry) =>
    isStudioOnDeviceModel(entry.id),
  )
    .slice()
    .sort((a, b) => {
      const aReady = installed.has(a.id) ? 0 : 1
      const bReady = installed.has(b.id) ? 0 : 1
      return aReady - bReady
    })
    .map((entry) => ({
      id: `ondevice:${entry.id}`,
      providerId: ONDEVICE_PROVIDER_ID,
      modelId: entry.id,
      label: onDeviceTitle(entry.id),
      selected: currentKey === `${ONDEVICE_PROVIDER_ID}/${entry.id}`,
      needsDownload: !installed.has(entry.id),
    }))
  if (!models.length) return null
  return { id: 'ondevice', models }
}

/** 分组只在对应来源已登记时出现；没登记整组不产出。 */
const GROUP_SOURCE_KIND: Record<
  StudioComposerModelGroupId,
  AiSourceKind
> = {
  official: 'pocket_official',
  byok: 'byok',
  ondevice: 'ondevice',
}

export function buildStudioComposerModelGroups(opts: {
  settings: ApiSettings
  catalog?: OfficialLlmCatalog | null
  writeTier: EffortModelTier
  installedModelIds: Iterable<string>
  onDeviceOnly: boolean
  includeOfficial: boolean
  includeByok: boolean
  includeOnDevice: boolean
  onDeviceTitle: (modelId: string) => string
  sources: readonly ListedAiSource[]
}): StudioComposerModelGroupDraft[] {
  const registered = new Set(opts.sources.map((row) => row.kind))
  const listed = (id: StudioComposerModelGroupId) =>
    registered.has(GROUP_SOURCE_KIND[id])
  const settings = adoptOwnAiIfOfficialUnavailable(opts.settings)
  const currentKey = currentBindingKey(settings, opts.writeTier)
  const installed = new Set(opts.installedModelIds)
  const local = listed('ondevice')
    ? onDeviceGroup(installed, currentKey, opts.onDeviceTitle)
    : null

  if (opts.onDeviceOnly) return local ? [local] : []

  const groups = new Map<StudioComposerModelGroupId, StudioComposerModelGroupDraft>()
  if (opts.includeOfficial && listed('official')) {
    const official = officialGroup(opts.catalog, currentKey)
    if (official) groups.set(official.id, official)
  }
  if (opts.includeByok && listed('byok')) {
    const byok = byokGroup(settings, currentKey)
    if (byok) groups.set(byok.id, byok)
  }
  if (opts.includeOnDevice && local) groups.set(local.id, local)
  return aiChannelOrder()
    .map((id) => groups.get(id))
    .filter((group): group is StudioComposerModelGroupDraft => Boolean(group))
}

export function studioComposerSelectedChip(opts: {
  groups: StudioComposerModelGroupDraft[]
  fallbackLabel: string
}): { groupId: StudioComposerModelGroupId | null; modelLabel: string } {
  for (const group of opts.groups) {
    const selected = group.models.find((model) => model.selected)
    if (selected) {
      return { groupId: group.id, modelLabel: selected.label }
    }
  }
  return { groupId: null, modelLabel: opts.fallbackLabel }
}
