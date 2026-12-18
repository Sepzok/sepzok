/**
 * One write path for official / BYOK slot bindings (settings + Studio).
 * customizeEnabled stays an API field — UI never asks the user to toggle it.
 */
import type {
  AiModelRef,
  ApiSettings,
  EffortModelTier,
  LlmCapabilityId,
} from '../../types'
import { OFFICIAL_AI_MODELS } from '../cloud/officialAiModels.ts'
import { withResolvedModel } from './resolveEffortModel.ts'
import {
  findModel,
  findProvider,
  OFFICIAL_PROVIDER_DISPLAY_NAME,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import {
  emptyBindings,
  ensureConfigSets,
  findDefaultConfigSetId,
  modelsMatchingCapability,
  projectEffortBindingsFromConfigSets,
  TEXT_EFFORT_TIERS,
} from './configSets.ts'
import { remapRetiredDeepSeekModelId } from './presets.generated.ts'
import { ensureOnDeviceProvider } from './languageSlots.ts'
import {
  defaultOfficialModelCategories,
  modelMatchesCapability,
  normalizeModelCategories,
} from './modelCategories.ts'
import { isOnDeviceModelId, ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'
import type {
  OfficialCatalogModelPoolEntry,
  OfficialLlmCatalog,
} from './officialCatalog.ts'

export const OFFICIAL_MOBILE_MODEL_LIMIT = 2

export const USER_SLOT_CAPABILITIES = ['text', 'visual_understanding'] as const

export type UserSlotCapability = (typeof USER_SLOT_CAPABILITIES)[number]

export type OfficialPrefsBody = {
  preferredConfigSetId?: string | null
  customizeEnabled?: boolean
  customBindings?: Record<
    string,
    Record<string, { providerId: string; modelId: string } | null>
  > | null
}

export function isUserSlotCapability(
  cap: string | undefined,
): cap is UserSlotCapability {
  return cap === 'text' || cap === 'visual_understanding'
}

export function studioWriteTier(effortPreference: string): EffortModelTier {
  if (
    effortPreference === 'turbo' ||
    effortPreference === 'standard' ||
    effortPreference === 'siege' ||
    effortPreference === 'uncapped'
  ) {
    return effortPreference
  }
  return 'standard'
}

/** Model id for this Studio run tier — not the standard-tier legacy field. */
export function resolveStudioRunModel(
  settings: ApiSettings,
  effortTier: EffortModelTier,
): string {
  return withResolvedModel(settings, effortTier).model
}

export function officialCustomizeDialogueBody(ref: {
  providerId: string
  modelId: string
}): OfficialPrefsBody {
  const tierMap = Object.fromEntries(
    TEXT_EFFORT_TIERS.map((tier) => [
      tier,
      { providerId: ref.providerId, modelId: ref.modelId },
    ]),
  )
  return {
    customizeEnabled: true,
    customBindings: {
      text: tierMap,
    },
  }
}

/** @deprecated Use officialCustomizeDialogueBody — one model covers every dialogue tier. */
export function officialCustomizeSlotBody(
  _capability: UserSlotCapability,
  _tier: string,
  ref: { providerId: string; modelId: string },
): OfficialPrefsBody {
  return officialCustomizeDialogueBody(ref)
}

export function officialRestoreRecommendedBody(): OfficialPrefsBody {
  return {
    customizeEnabled: false,
    customBindings: null,
  }
}

export function officialSelectPairingBody(setId: string): OfficialPrefsBody {
  return {
    preferredConfigSetId: setId,
    customBindings: null,
    customizeEnabled: false,
  }
}

function sortDialoguePool(
  pool: OfficialCatalogModelPoolEntry[],
): OfficialCatalogModelPoolEntry[] {
  return [...pool].sort((a, b) => {
    const aText = modelMatchesCapability(
      normalizeModelCategories(a.categories),
      'text',
    )
      ? 0
      : 1
    const bText = modelMatchesCapability(
      normalizeModelCategories(b.categories),
      'text',
    )
      ? 0
      : 1
    return aText - bText
  })
}

export function officialMobilePool(
  catalog: OfficialLlmCatalog | null | undefined,
): OfficialCatalogModelPoolEntry[] {
  const pool = catalog?.modelPool || []
  const source = pool.length
    ? pool
    : catalog
      ? []
      : OFFICIAL_AI_MODELS.map((id) => ({
          providerId: POCKET_OFFICIAL_PROVIDER_ID,
          providerName: OFFICIAL_PROVIDER_DISPLAY_NAME,
          modelId: id,
          label: id,
          categories: defaultOfficialModelCategories(),
        }))
  const selectable = source.filter((entry) =>
    modelMatchesCapability(normalizeModelCategories(entry.categories), 'text'),
  )
  const online = sortDialoguePool(
    selectable.length ? selectable : source,
  ).filter(
    (entry) =>
      entry.providerId !== ONDEVICE_PROVIDER_ID &&
      !isOnDeviceModelId(entry.modelId),
  )
  return online.slice(0, OFFICIAL_MOBILE_MODEL_LIMIT)
}

/** @deprecated Phone UI uses officialMobilePool (max 2, no vision split). */
export function officialPoolForCapability(
  catalog: OfficialLlmCatalog | null | undefined,
  _capability: LlmCapabilityId,
): OfficialCatalogModelPoolEntry[] {
  return officialMobilePool(catalog)
}

function bindingToStore(
  settings: ApiSettings,
  ref: AiModelRef | null,
): AiModelRef | null {
  if (!ref?.modelId) return ref
  const modelId = remapRetiredDeepSeekModelId(ref.modelId)
  if (modelId === ref.modelId) return ref
  const provider = findProvider(settings.providers, ref.providerId)
  if (!provider || !findModel(provider, modelId)) return ref
  return { ...ref, modelId }
}

export function applyLocalSlotBinding(
  settings: ApiSettings,
  capability: LlmCapabilityId,
  tier: string,
  ref: AiModelRef | null,
): ApiSettings {
  const withProvider =
    ref?.providerId === ONDEVICE_PROVIDER_ID
      ? ensureOnDeviceProvider(settings)
      : settings
  const stored = bindingToStore(withProvider, ref)
  const configSets = ensureConfigSets(withProvider)
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return withProvider
  }
  const set = configSets[setId]
  if (!set) return withProvider
  const bindings = {
    ...emptyBindings(),
    ...(set.bindings || {}),
  }
  const tierMap = {
    ...((bindings[capability] || {}) as Record<string, AiModelRef | null>),
    [tier]: stored,
  }
  ;(bindings as Record<string, unknown>)[capability] = tierMap
  const nextSets = {
    ...configSets,
    [setId]: { ...set, bindings },
  }
  const effortBindings = projectEffortBindingsFromConfigSets(nextSets)
  return {
    ...withProvider,
    configSets: nextSets,
    effortBindings,
    ...projectLegacyFields({
      providers: withProvider.providers,
      effortBindings,
    }),
  }
}

/** Bind one dialogue model across every text tier. Visual stays a vision model. */
export function applyLocalDialogueBinding(
  settings: ApiSettings,
  ref: AiModelRef | null,
): ApiSettings {
  let next = settings
  for (const tier of TEXT_EFFORT_TIERS) {
    next = applyLocalSlotBinding(next, 'text', tier, ref)
  }
  return next
}

export function resolveTextSlotLabel(opts: {
  settings: ApiSettings
  /** Pass the resolved config-set binding when the caller already has it. */
  binding?: AiModelRef
  catalog?: OfficialLlmCatalog | null
  tier: EffortModelTier
  onDeviceTitle?: (modelId: string) => string | undefined
}): string {
  const binding = opts.binding ?? opts.settings.effortBindings?.[opts.tier]
  if (binding?.providerId === ONDEVICE_PROVIDER_ID && binding.modelId) {
    return opts.onDeviceTitle?.(binding.modelId) || binding.modelId
  }
  const fromCatalog = opts.catalog?.capabilities?.text?.[opts.tier]
  if (
    fromCatalog &&
    (!binding?.modelId || binding.modelId === fromCatalog.modelId)
  ) {
    return fromCatalog.label || fromCatalog.modelId
  }
  if (binding?.modelId) {
    const provider = findProvider(opts.settings.providers, binding.providerId)
    const model = provider ? findModel(provider, binding.modelId) : undefined
    return model?.label || binding.modelId
  }
  return fromCatalog?.label || fromCatalog?.modelId || ''
}

export function localModelsForSlot(
  settings: ApiSettings,
  capability: LlmCapabilityId,
): Array<{
  providerId: string
  providerName: string
  modelId: string
  label: string
}> {
  return modelsMatchingCapability(settings, capability)
}

export function catalogHasCustomSlots(
  catalog: OfficialLlmCatalog | null | undefined,
): boolean {
  return catalog?.customizeEnabled === true
}
