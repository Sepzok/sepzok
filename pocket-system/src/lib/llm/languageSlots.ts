/**
 * LLM (text / Studio) vs SLM (on-device chat) slot isolation.
 * SLM-only packs stay on slm. Studio-eligible packs (llm category) may bind text.
 */
import { isByokHttpProviderKind } from './protocolWireRegistry.ts'
import type {
  AiConfigSet,
  AiModelRef,
  ApiSettings,
  EffortModelTier,
} from '../../types'
import {
  createOnDeviceProvider,
  findProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import {
  ensureConfigSets,
  findDefaultConfigSetId,
  projectEffortBindingsFromConfigSets,
  TEXT_EFFORT_TIERS,
} from './configSets.ts'
import { isChatOnDeviceModel, isStudioOnDeviceModel } from './ondevice/catalog.ts'
import { ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'
import type { OnDeviceLlmPrefs } from './ondevice/prefs.ts'
import {
  capabilityTierForModelId,
  effortTiersForCapabilityTier,
  seedEmptySlmBindings,
} from './ondevice/tiers.ts'

function isOnDeviceRef(ref: AiModelRef | null | undefined): boolean {
  return Boolean(ref?.providerId === ONDEVICE_PROVIDER_ID && ref.modelId)
}

function defaultLlmRef(settings: ApiSettings): AiModelRef | null {
  const official = findProvider(settings.providers, POCKET_OFFICIAL_PROVIDER_ID)
  const officialModel = official?.models[0]
  if (official && officialModel) {
    return { providerId: official.id, modelId: officialModel.id }
  }
  const byok = settings.providers.find(
    (p) => isByokHttpProviderKind(p.kind),
  )
  const byokModel = byok?.models[0]
  if (byok && byokModel) {
    return { providerId: byok.id, modelId: byokModel.id }
  }
  return null
}

export function ensureOnDeviceProvider(settings: ApiSettings): ApiSettings {
  if (settings.providers.some((p) => p.kind === 'ondevice')) return settings
  return { ...settings, providers: [...settings.providers, createOnDeviceProvider()] }
}

export function slmRefForModel(modelId: string): AiModelRef {
  return { providerId: ONDEVICE_PROVIDER_ID, modelId }
}

export function bindTextOnDevice(
  settings: ApiSettings,
  modelId: string,
): ApiSettings {
  if (!isStudioOnDeviceModel(modelId)) return settings
  const withProvider = ensureOnDeviceProvider(settings)
  const configSets = ensureConfigSets(withProvider)
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return withProvider
  }
  const set = configSets[setId]
  if (!set) return withProvider
  const text: Partial<Record<EffortModelTier, AiModelRef | null>> = {
    ...(set.bindings?.text || {}),
  }
  const ref = slmRefForModel(modelId)
  for (const tier of TEXT_EFFORT_TIERS) text[tier] = ref
  const nextSets = {
    ...configSets,
    [setId]: {
      ...set,
      bindings: { ...set.bindings, text },
    },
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

export function unbindTextOnDevice(settings: ApiSettings): ApiSettings {
  return peelOnDeviceFromLlmSlot(settings, { studioEligibleToo: true })
}

export function bindSlmOnDevice(
  settings: ApiSettings,
  modelId: string,
): ApiSettings {
  if (!isChatOnDeviceModel(modelId)) return settings
  const withProvider = ensureOnDeviceProvider(settings)
  const configSets = ensureConfigSets(withProvider)
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return withProvider
  }
  const set = configSets[setId]
  if (!set) return withProvider
  const slm: Partial<Record<EffortModelTier, AiModelRef | null>> = {
    ...(set.bindings?.slm || {}),
  }
  const ref = slmRefForModel(modelId)
  const slots = effortTiersForCapabilityTier(
    capabilityTierForModelId(modelId) || 'standard',
  )
  for (const tier of slots) slm[tier] = ref
  const nextSlm = seedEmptySlmBindings(slm)
  const nextSets = {
    ...configSets,
    [setId]: {
      ...set,
      bindings: { ...set.bindings, slm: nextSlm },
    },
  }
  return {
    ...withProvider,
    configSets: nextSets,
    effortBindings: projectEffortBindingsFromConfigSets(nextSets),
  }
}

export function unbindSlmOnDevice(
  settings: ApiSettings,
  modelId?: string,
): ApiSettings {
  const configSets = ensureConfigSets(settings)
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return settings
  }
  const set = configSets[setId]
  if (!set) return settings
  const slm = { ...(set.bindings?.slm || {}) }
  let changed = false
  for (const tier of TEXT_EFFORT_TIERS) {
    const ref = slm[tier]
    if (!isOnDeviceRef(ref)) continue
    if (modelId && ref!.modelId !== modelId) continue
    slm[tier] = null
    changed = true
  }
  if (!changed) return settings
  const nextSets = {
    ...configSets,
    [setId]: {
      ...set,
      bindings: { ...set.bindings, slm: seedEmptySlmBindings(slm) },
    },
  }
  return {
    ...settings,
    configSets: nextSets,
    effortBindings: projectEffortBindingsFromConfigSets(nextSets),
  }
}

export function peelOnDeviceFromLlmSlot(
  settings: ApiSettings,
  opts?: { studioEligibleToo?: boolean },
): ApiSettings {
  const withProvider = ensureOnDeviceProvider(settings)
  const configSets = { ...ensureConfigSets(withProvider) }
  const fallback = defaultLlmRef(withProvider)
  let movedModelId = ''
  let changed = false

  const nextSets: Record<string, AiConfigSet> = {}
  for (const [id, set] of Object.entries(configSets)) {
    const text = { ...(set.bindings?.text || {}) }
    const slm = { ...(set.bindings?.slm || {}) }
    let setChanged = false
    for (const tier of TEXT_EFFORT_TIERS) {
      const ref = text[tier]
      if (!isOnDeviceRef(ref)) continue
      if (!opts?.studioEligibleToo && isStudioOnDeviceModel(ref!.modelId)) continue
      if (!movedModelId) movedModelId = ref!.modelId
      if (!isOnDeviceRef(slm[tier])) slm[tier] = ref
      text[tier] = fallback
      setChanged = true
    }
    nextSets[id] = setChanged
      ? { ...set, bindings: { ...set.bindings, text, slm } }
      : set
    if (setChanged) changed = true
  }

  if (!changed) {
    return { ...withProvider, configSets: nextSets }
  }
  return {
    ...withProvider,
    configSets: nextSets,
    effortBindings: projectEffortBindingsFromConfigSets(nextSets),
  }
}

/** Light-app / gateway sepzok-llm route — independent of Studio text slot. */
export function hostSlmUsesOnDevice(prefs: OnDeviceLlmPrefs): boolean {
  if (!prefs.lightAppUsesOnDevice) return false
  const id = prefs.activeModelId.trim()
  return Boolean(id && prefs.installedModelIds.includes(id))
}
