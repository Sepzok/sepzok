/**
 * Local config sets — isomorphic to Ops LLM platform configSets.
 */
import type {
  AiConfigSet,
  AiConfigSetBindings,
  AiModelRef,
  ApiSettings,
  EffortBinding,
  EffortModelTier,
  LlmCapabilityId,
  MediaModelTier,
} from '../../types'
import {
  modelMatchesCapability,
  normalizeModelCategories,
} from './modelCategories.ts'
import {
  findModel,
  findProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { BYOK_PRESETS } from './presets.generated.ts'
import { remapRetiredByokModelId } from './byokPresetCatalog.ts'
import { defaultSlmBindings, seedEmptySlmBindings } from './ondevice/tiers.ts'

export const TEXT_EFFORT_TIERS: EffortModelTier[] = [
  'turbo',
  'standard',
  'siege',
  'uncapped',
]

export const MEDIA_TIERS: MediaModelTier[] = [
  'economy',
  'standard',
  'premium',
]

export const LOCAL_CAPABILITIES: LlmCapabilityId[] = [
  'text',
  'chat',
  'slm',
  'visual_understanding',
  'image_generation',
  'video_generation',
  'mesh_3d',
  'speech_synthesis',
]

export function tiersForCapability(
  capability: LlmCapabilityId,
): readonly string[] {
  if (
    capability === 'text' ||
    capability === 'chat' ||
    capability === 'slm' ||
    capability === 'visual_understanding'
  ) {
    return TEXT_EFFORT_TIERS
  }
  return MEDIA_TIERS
}

export function findDefaultConfigSetId(
  configSets: Record<string, AiConfigSet> | undefined,
): string {
  const entries = Object.entries(configSets || {})
  const defaults = entries.filter(([, s]) => s.isDefault)
  if (defaults.length === 1) return defaults[0]![0]
  if (defaults.length > 1) {
    throw new Error('本地默认配置套不唯一')
  }
  throw new Error('未设置本地默认配置套')
}

export function projectEffortBindingsFromConfigSets(
  configSets: Record<string, AiConfigSet>,
): Record<EffortModelTier, EffortBinding> {
  const setId = findDefaultConfigSetId(configSets)
  const text = configSets[setId]?.bindings?.text || {}
  const out = {} as Record<EffortModelTier, EffortBinding>
  for (const tier of TEXT_EFFORT_TIERS) {
    const ref = text[tier]
    if (ref?.providerId && ref?.modelId) {
      out[tier] = { providerId: ref.providerId, modelId: ref.modelId }
    } else {
      out[tier] = { providerId: '', modelId: '' }
    }
  }
  return out
}

/** Build default local config set from legacy effortBindings. */
export function configSetsFromEffortBindings(
  effortBindings: Record<EffortModelTier, EffortBinding>,
): Record<string, AiConfigSet> {
  const text: Partial<Record<EffortModelTier, AiModelRef | null>> = {}
  for (const tier of TEXT_EFFORT_TIERS) {
    const b = effortBindings[tier]
    text[tier] =
      b?.providerId && b?.modelId
        ? { providerId: b.providerId, modelId: b.modelId }
        : null
  }
  return {
    local: {
      name: '本地默认',
      isDefault: true,
      bindings: { text, slm: defaultSlmBindings() },
    },
  }
}

/**
 * Drop visual_understanding rows whose model cannot do vision so seed can
 * refill. Does not invent a language-only stand-in.
 */
export function clearMismatchedVisualBindings(
  settings: ApiSettings,
  configSets: Record<string, AiConfigSet>,
): Record<string, AiConfigSet> {
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return configSets
  }
  const set = configSets[setId]
  if (!set) return configSets
  const visual = { ...(set.bindings?.visual_understanding || {}) }
  let changed = false
  for (const tier of TEXT_EFFORT_TIERS) {
    const cur = visual[tier]
    if (!cur?.providerId || !cur?.modelId) continue
    const provider = findProvider(settings.providers, cur.providerId)
    const model = provider ? findModel(provider, cur.modelId) : undefined
    const cats = normalizeModelCategories(model?.categories)
    if (model && modelMatchesCapability(cats, 'visual_understanding')) continue
    visual[tier] = null
    changed = true
  }
  if (!changed) return configSets
  return {
    ...configSets,
    [setId]: {
      ...set,
      bindings: {
        ...set.bindings,
        visual_understanding: visual,
      },
    },
  }
}

/**
 * Fill empty visual_understanding tiers on the default config set.
 * Prefer pocket_official vision models; if none, use BYOK / other providers
 * that advertise visual_understanding. Never overwrites existing bindings;
 * never falls back to a language-only text model.
 */
export function seedVisualBindingsFromProviders(
  settings: ApiSettings,
  configSets: Record<string, AiConfigSet>,
): Record<string, AiConfigSet> {
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return configSets
  }
  const set = configSets[setId]
  if (!set) return configSets

  const official = findProvider(settings.providers, POCKET_OFFICIAL_PROVIDER_ID)
  const officialVision = (official?.models || []).filter((m) =>
    normalizeModelCategories(m.categories).includes('visual_understanding'),
  )
  const byokVision = settings.providers.flatMap((p) => {
    if (p.id === POCKET_OFFICIAL_PROVIDER_ID) return []
    return p.models
      .filter((m) =>
        normalizeModelCategories(m.categories).includes('visual_understanding'),
      )
      .map((m) => ({ providerId: p.id, model: m }))
  })

  const text = set.bindings?.text || {}
  const visual = { ...(set.bindings?.visual_understanding || {}) }
  let changed = false

  for (const tier of TEXT_EFFORT_TIERS) {
    const cur = visual[tier]
    if (cur?.providerId && cur?.modelId) continue

    const textModelId = text[tier]?.modelId
    if (official && officialVision.length) {
      const pick =
        (textModelId && officialVision.find((m) => m.id === textModelId)) ||
        officialVision[0]!
      visual[tier] = {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: pick.id,
      }
      changed = true
      continue
    }
    if (!byokVision.length) continue
    const pick =
      (textModelId &&
        byokVision.find((row) => row.model.id === textModelId)) ||
      byokVision[0]!
    visual[tier] = {
      providerId: pick.providerId,
      modelId: pick.model.id,
    }
    changed = true
  }

  if (!changed) return configSets
  return {
    ...configSets,
    [setId]: {
      ...set,
      bindings: {
        ...set.bindings,
        visual_understanding: visual,
      },
    },
  }
}

function seedSlmBindingsOnDefaultSet(
  configSets: Record<string, AiConfigSet>,
): Record<string, AiConfigSet> {
  let setId: string
  try {
    setId = findDefaultConfigSetId(configSets)
  } catch {
    return configSets
  }
  const set = configSets[setId]
  if (!set) return configSets
  const slm = seedEmptySlmBindings(set.bindings?.slm)
  return {
    ...configSets,
    [setId]: {
      ...set,
      bindings: { ...set.bindings, slm },
    },
  }
}

export function remapRetiredDeepSeekConfigSets(
  configSets: Record<string, AiConfigSet>,
  providers?: ApiSettings['providers'],
): Record<string, AiConfigSet> {
  let changed = false
  const next: Record<string, AiConfigSet> = {}
  for (const [id, set] of Object.entries(configSets)) {
    const bindings = set.bindings || {}
    let bindingsChanged = false
    const nextBindings: AiConfigSetBindings = { ...bindings }
    for (const cap of LOCAL_CAPABILITIES) {
      const tierMap = bindings[cap]
      if (!tierMap) continue
      const remapped: Record<string, AiModelRef | null | undefined> = {
        ...tierMap,
      }
      let capChanged = false
      for (const [tier, ref] of Object.entries(tierMap)) {
        if (!ref?.modelId) continue
        const modelId = remapRetiredByokModelId(
          ref.modelId,
          ref.providerId,
          BYOK_PRESETS,
        )
        if (modelId === ref.modelId) continue
        if (providers?.length) {
          const provider = findProvider(providers, ref.providerId)
          if (!provider || !findModel(provider, modelId)) continue
        }
        remapped[tier] = { ...ref, modelId }
        capChanged = true
      }
      if (capChanged) {
        nextBindings[cap] = remapped as typeof tierMap
        bindingsChanged = true
      }
    }
    if (bindingsChanged) {
      changed = true
      next[id] = { ...set, bindings: nextBindings }
    } else {
      next[id] = set
    }
  }
  return changed ? next : configSets
}

export function ensureConfigSets(settings: ApiSettings): Record<string, AiConfigSet> {
  const raw =
    settings.configSets && Object.keys(settings.configSets).length
      ? remapRetiredDeepSeekConfigSets(settings.configSets, settings.providers)
      : configSetsFromEffortBindings(settings.effortBindings)
  return seedSlmBindingsOnDefaultSet(
    seedVisualBindingsFromProviders(
      settings,
      clearMismatchedVisualBindings(settings, raw),
    ),
  )
}

export function assertBindingCategory(
  settings: ApiSettings,
  capability: LlmCapabilityId,
  ref: AiModelRef,
): void {
  const provider = findProvider(settings.providers, ref.providerId)
  if (!provider) {
    throw new Error(`未知供应商：${ref.providerId}`)
  }
  const model = findModel(provider, ref.modelId)
  if (!model) {
    throw new Error(`未知模型：${ref.providerId}/${ref.modelId}`)
  }
  const cats = normalizeModelCategories(model.categories)
  if (!modelMatchesCapability(cats, capability)) {
    throw new Error(
      `模型 ${model.id} 不能绑定 ${capability}（categories=${cats.join(',')}）`,
    )
  }
}

export function resolveLocalBinding(
  settings: ApiSettings,
  capability: LlmCapabilityId,
  tier: string,
): {
  providerId: string
  modelId: string
  configSetId: string
  baseUrl: string
  apiKey: string
  aiTransport: 'byok' | 'pocket_proxy' | 'ondevice'
} {
  const configSets = ensureConfigSets(settings)
  const setId = findDefaultConfigSetId(configSets)
  const set = configSets[setId]!
  const tiers = tiersForCapability(capability)
  if (!tiers.includes(tier)) {
    throw new Error(`档位无效：${capability}/${tier}`)
  }
  const ref = (set.bindings?.[capability] as Record<string, AiModelRef | null> | undefined)?.[
    tier
  ]
  if (!ref?.providerId || !ref?.modelId) {
    throw new Error(`配置套 ${setId} 未绑定 ${capability}/${tier}`)
  }
  assertBindingCategory(settings, capability, ref)
  const provider = findProvider(settings.providers, ref.providerId)
  if (!provider) throw new Error(`未知供应商：${ref.providerId}`)
  const model = findModel(provider, ref.modelId)
  if (!model) throw new Error(`未知模型：${ref.modelId}`)

  if (provider.kind === 'ondevice') {
    return {
      providerId: provider.id,
      modelId: model.id,
      configSetId: setId,
      baseUrl: '',
      apiKey: '',
      aiTransport: 'ondevice',
    }
  }
  if (provider.kind === 'pocket_official') {
    return {
      providerId: provider.id,
      modelId: model.id,
      configSetId: setId,
      baseUrl: '',
      apiKey: '',
      aiTransport: 'pocket_proxy',
    }
  }
  return {
    providerId: provider.id,
    modelId: model.id,
    configSetId: setId,
    baseUrl: (model.baseUrl || provider.baseUrl || '').replace(/\/$/, ''),
    apiKey: provider.apiKey || '',
    aiTransport: 'byok',
  }
}

export function modelsMatchingCapability(
  settings: ApiSettings,
  capability: LlmCapabilityId,
): Array<{ providerId: string; providerName: string; modelId: string; label: string }> {
  const out: Array<{
    providerId: string
    providerName: string
    modelId: string
    label: string
  }> = []
  for (const p of settings.providers) {
    for (const m of p.models) {
      const cats = normalizeModelCategories(m.categories)
      if (!modelMatchesCapability(cats, capability)) continue
      out.push({
        providerId: p.id,
        providerName: p.name,
        modelId: m.id,
        label: m.label || m.id,
      })
    }
  }
  return out
}

export function emptyBindings(): AiConfigSetBindings {
  return {
    text: Object.fromEntries(TEXT_EFFORT_TIERS.map((t) => [t, null])),
    chat: Object.fromEntries(TEXT_EFFORT_TIERS.map((t) => [t, null])),
    slm: Object.fromEntries(TEXT_EFFORT_TIERS.map((t) => [t, null])),
    visual_understanding: Object.fromEntries(
      TEXT_EFFORT_TIERS.map((t) => [t, null]),
    ),
    image_generation: Object.fromEntries(MEDIA_TIERS.map((t) => [t, null])),
    video_generation: Object.fromEntries(MEDIA_TIERS.map((t) => [t, null])),
    mesh_3d: Object.fromEntries(MEDIA_TIERS.map((t) => [t, null])),
    speech_synthesis: Object.fromEntries(MEDIA_TIERS.map((t) => [t, null])),
  }
}
