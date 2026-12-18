/**
 * Multi-provider AI settings helpers (official + chat_completions + messages).
 */
import type {
  AiModelBillingMethod,
  AiModelConfig,
  AiProviderConfig,
  AiProviderKind,
  ApiSettings,
  EffortBinding,
  EffortModelTier,
  ModelRateCny,
} from '../../types'
import {
  DEFAULT_OFFICIAL_AI_MODEL,
  OFFICIAL_AI_MODELS,
} from '../cloud/officialAiModels.ts'
import {
  canonicalProviderKind,
  isByokHttpProviderKind,
} from './protocolWireRegistry.ts'
import {
  DEFAULT_MODEL_RATES_CNY,
  isStaleShippedPresetRate,
  isValidModelRateCny,
} from './cost.ts'
import {
  DEFAULT_ANTHROPIC_PROVIDER_ID,
  DEFAULT_EFFORT_MODEL,
  DEFAULT_MODELS,
  BYOK_PRESETS,
  anthropicPreset,
  preset as defaultByokPreset,
} from './presets.generated.ts'
import {
  remapRetiredByokModelId,
  type ByokPresetCatalogEntry,
} from './byokPresetCatalog.ts'
import {
  byokCategoriesForModel,
  defaultByokModelCategories,
  defaultOfficialModelCategories,
  normalizeModelCategories,
  upgradeLanguageClassCategories,
  type ModelCategoryId,
} from './modelCategories.ts'
import { isStudioOnDeviceModel, ONDEVICE_MODELS } from './ondevice/catalog.ts'
import { ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'

export { ONDEVICE_PROVIDER_ID }

export type { ModelCategoryId }
export {
  languageModelsOnly,
  modelHasCategory,
  MODEL_CATEGORY_GROUPS,
} from './modelCategories.ts'

export const POCKET_OFFICIAL_PROVIDER_ID = 'pocket_official'
export const DEFAULT_BYOK_PROVIDER_ID = defaultByokPreset.providerId

export function defaultByokPresetAvailable(): boolean {
  return Boolean(defaultByokPreset.baseUrl.trim() && defaultByokPreset.name.trim())
}

export function defaultByokPresetName(): string {
  return defaultByokPreset.name
}

export function defaultByokModelId(): string {
  return defaultByokPreset.defaultModel
}
export { DEFAULT_ANTHROPIC_PROVIDER_ID }

/** BYOK HTTP providers: OpenAI Chat Completions or Anthropic Messages. */
export function isByokHttpProvider(
  provider: AiProviderConfig | undefined,
): boolean {
  return isByokHttpProviderKind(provider?.kind)
}

/** Active BYOK HTTP provider for the standard-tier (or baseUrl match). */
export function activeByokHttpProvider(
  settings: Pick<ApiSettings, 'providers' | 'effortBindings' | 'baseUrl'>,
): AiProviderConfig | undefined {
  const binding = settings.effortBindings?.standard
  if (binding?.providerId) {
    const bound = findProvider(settings.providers, binding.providerId)
    if (isByokHttpProvider(bound)) return bound
  }
  const base = (settings.baseUrl || '').replace(/\/$/, '')
  if (base) {
    const matched = settings.providers.find(
      (p) =>
        isByokHttpProvider(p) && (p.baseUrl || '').replace(/\/$/, '') === base,
    )
    if (matched) return matched
  }
  return settings.providers.find((p) => isByokHttpProvider(p))
}

/** Wire format for BYOK HTTP: Anthropic Messages vs OpenAI Chat Completions. */
export function resolveByokHttpWire(
  settings: Pick<ApiSettings, 'providers' | 'effortBindings' | 'baseUrl'>,
): 'chat_completions' | 'messages' {
  return activeByokHttpProvider(settings)?.kind === 'messages'
    ? 'messages'
    : 'chat_completions'
}

const EFFORT_TIERS: EffortModelTier[] = [
  'turbo',
  'standard',
  'siege',
  'uncapped',
]

export function defaultOfficialModels(
  allowed: string[] = [...OFFICIAL_AI_MODELS],
): AiModelConfig[] {
  const ids = allowed.length ? allowed : [...OFFICIAL_AI_MODELS]
  const categories = defaultOfficialModelCategories()
  return ids.map((id) => ({
    id,
    billingEnabled: true,
    billingMethod: 'cloud_quota' as const,
    categories: [...categories],
  }))
}

import { defaultByokModels } from './defaultByokModels.ts'
export { defaultByokModels }

export const OFFICIAL_PROVIDER_DISPLAY_NAME = '随造官方'

const STALE_OFFICIAL_PROVIDER_NAMES = new Set([
  'Pocket 官方',
  '造格官方',
  'ZaoGet Official',
])

export function createOfficialProvider(
  allowed?: string[],
): AiProviderConfig {
  return {
    id: POCKET_OFFICIAL_PROVIDER_ID,
    kind: 'pocket_official',
    name: OFFICIAL_PROVIDER_DISPLAY_NAME,
    models: defaultOfficialModels(allowed),
  }
}

export function createOnDeviceProvider(): AiProviderConfig {
  return {
    id: ONDEVICE_PROVIDER_ID,
    kind: 'ondevice',
    name: '设备内模型',
    models: ONDEVICE_MODELS.filter((m) => Boolean(m.capabilityTier)).map((m) => ({
      id: m.id,
      label: m.id,
      billingEnabled: false,
      billingMethod: 'cloud_quota' as const,
      supportsTools: m.capabilities.includes('tool_use'),
      categories: [...m.capabilities],
    })),
  }
}

export function isOnDeviceProvider(provider: AiProviderConfig | undefined): boolean {
  return provider?.kind === 'ondevice'
}

/** True only when the programming LLM (text) slot is bound to on-device. */
export function hostLlmUsesOnDevice(settings: ApiSettings): boolean {
  const binding = settings.effortBindings?.standard
  const provider = binding
    ? findProvider(settings.providers, binding.providerId)
    : undefined
  return provider?.kind === 'ondevice'
}

export function createByokProvider(opts: {
  id?: string
  name?: string
  baseUrl?: string
  apiKey?: string
  models?: string[]
  rates?: Record<string, ModelRateCny>
  billingEnabled?: boolean
}): AiProviderConfig {
  return {
    id: opts.id || DEFAULT_BYOK_PROVIDER_ID,
    kind: 'chat_completions',
    name: opts.name || defaultByokPreset.name,
    baseUrl: (opts.baseUrl || defaultByokPreset.baseUrl).replace(/\/$/, ''),
    apiKey: opts.apiKey || '',
    models: defaultByokModels(
      opts.models || [...DEFAULT_MODELS],
      opts.rates,
      opts.billingEnabled !== false,
    ),
  }
}

export function createAnthropicProvider(opts: {
  id?: string
  name?: string
  baseUrl?: string
  apiKey?: string
  models?: string[]
  rates?: Record<string, ModelRateCny>
  billingEnabled?: boolean
} = {}): AiProviderConfig {
  return {
    id: opts.id || DEFAULT_ANTHROPIC_PROVIDER_ID,
    kind: 'messages',
    name: opts.name || anthropicPreset.name,
    baseUrl: (opts.baseUrl || anthropicPreset.baseUrl).replace(/\/$/, ''),
    apiKey: opts.apiKey || '',
    models: defaultByokModels(
      opts.models || [...anthropicPreset.models],
      opts.rates,
      opts.billingEnabled !== false,
    ),
  }
}

export function findProvider(
  providers: AiProviderConfig[],
  providerId: string,
): AiProviderConfig | undefined {
  return providers.find((p) => p.id === providerId)
}

export function findModel(
  provider: AiProviderConfig,
  modelId: string,
): AiModelConfig | undefined {
  return provider.models.find((m) => m.id === modelId)
}

export function normalizeBillingMethod(
  value: unknown,
  kind: AiProviderKind,
): AiModelBillingMethod {
  if (value === 'cny_token' || value === 'cloud_quota') return value
  return kind === 'pocket_official' ? 'cloud_quota' : 'cny_token'
}

export function normalizeModelConfig(
  raw: unknown,
  kind: AiProviderKind,
  providerId = '',
): AiModelConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id.trim() : ''
  if (!id) return null
  const billingMethod = normalizeBillingMethod(o.billingMethod, kind)
  const ratesCny =
    billingMethod === 'cny_token' && isValidModelRateCny(o.ratesCny)
      ? o.ratesCny
      : DEFAULT_MODEL_RATES_CNY[id]
  const fallbackCats =
    kind === 'pocket_official'
      ? defaultOfficialModelCategories()
      : byokCategoriesForModel(id)
  const visionId =
    kind === 'pocket_official' ? '' : defaultByokPreset.visionModel
  const model: AiModelConfig = {
    id,
    label: typeof o.label === 'string' ? o.label : undefined,
    billingEnabled: o.billingEnabled !== false,
    billingMethod,
    ratesCny: billingMethod === 'cny_token' ? ratesCny : undefined,
    categories: ensureKnownVisionCategory(
      id,
      upgradeLanguageClassCategories(
        normalizeModelCategories(o.categories, fallbackCats),
        kind,
      ),
      visionId,
      providerId || (kind === 'pocket_official' ? '' : DEFAULT_BYOK_PROVIDER_ID),
    ),
  }
  if (typeof o.supportsTools === 'boolean') {
    model.supportsTools = o.supportsTools
  }
  if (typeof o.baseUrl === 'string' && o.baseUrl.trim()) {
    model.baseUrl = o.baseUrl.trim().replace(/\/$/, '')
  }
  if (o.maxTokens != null && Number.isFinite(Number(o.maxTokens))) {
    model.maxTokens = Number(o.maxTokens)
  }
  return model
}

export function normalizeProvider(raw: unknown): AiProviderConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const storedKind = typeof o.kind === 'string' ? canonicalProviderKind(o.kind) : ''
  const kind: AiProviderKind =
    storedKind === 'pocket_official'
      ? 'pocket_official'
      : storedKind === 'ondevice'
        ? 'ondevice'
        : storedKind === 'messages'
          ? 'messages'
          : 'chat_completions'
  const id =
    typeof o.id === 'string' && o.id.trim()
      ? o.id.trim()
      : kind === 'pocket_official'
        ? POCKET_OFFICIAL_PROVIDER_ID
        : kind === 'ondevice'
          ? ONDEVICE_PROVIDER_ID
          : kind === 'messages'
            ? DEFAULT_ANTHROPIC_PROVIDER_ID
            : DEFAULT_BYOK_PROVIDER_ID
  const rawName = typeof o.name === 'string' ? o.name.trim() : ''
  const name =
    kind === 'pocket_official'
      ? rawName && !STALE_OFFICIAL_PROVIDER_NAMES.has(rawName)
        ? rawName
        : OFFICIAL_PROVIDER_DISPLAY_NAME
      : rawName
        ? rawName
        : kind === 'ondevice'
          ? '设备内模型'
          : kind === 'messages'
            ? anthropicPreset.name
            : '对话补全接口'
  if (kind === 'ondevice') {
    return createOnDeviceProvider()
  }
  const modelsRaw = Array.isArray(o.models) ? o.models : []
  const models = modelsRaw
    .map((m) => normalizeModelConfig(m, kind, id))
    .filter((m): m is AiModelConfig => Boolean(m))
  if (models.length === 0) {
    if (kind === 'pocket_official') {
      models.push(...defaultOfficialModels())
    } else if (kind === 'messages') {
      models.push(...defaultByokModels([...anthropicPreset.models]))
    } else {
      models.push(...defaultByokModels())
    }
  }
  const provider: AiProviderConfig = {
    id,
    kind,
    name,
    models,
  }
  if (kind === 'chat_completions') {
    provider.baseUrl = (
      typeof o.baseUrl === 'string' && o.baseUrl.trim()
        ? o.baseUrl
        : defaultByokPreset.baseUrl
    ).replace(/\/$/, '')
    provider.apiKey = typeof o.apiKey === 'string' ? o.apiKey : ''
  }
  if (kind === 'messages') {
    provider.baseUrl = (
      typeof o.baseUrl === 'string' && o.baseUrl.trim()
        ? o.baseUrl
        : anthropicPreset.baseUrl
    ).replace(/\/$/, '')
    provider.apiKey = typeof o.apiKey === 'string' ? o.apiKey : ''
  }
  if (Array.isArray(o.supportedCategoryGroups)) {
    const groups = normalizeModelCategories(
      o.supportedCategoryGroups,
      kind === 'pocket_official'
        ? defaultOfficialModelCategories()
        : defaultByokModelCategories(),
    )
    provider.supportedCategoryGroups = groups
  }
  return provider
}

/** Apply the default BYOK preset onto its provider, or create that provider. */
export function applyDefaultByokPreset(
  providers: AiProviderConfig[],
): AiProviderConfig[] {
  const template = createByokProvider({})
  const idx = providers.findIndex((p) => p.id === DEFAULT_BYOK_PROVIDER_ID)
  if (idx < 0) {
    return [...providers, template]
  }
  const prev = providers[idx]
  const next = [...providers]
  next[idx] = {
    ...template,
    apiKey: prev.apiKey || '',
    // Keep user-added models that are not in the template; ensure template models exist
    models: mergeByokModels(
      template.models,
      prev.models,
      DEFAULT_BYOK_PROVIDER_ID,
      defaultByokPreset.visionModel,
      'chat_completions',
    ),
  }
  return next
}

function matchesByokPreset(
  provider: AiProviderConfig,
  preset: ByokPresetCatalogEntry,
): boolean {
  if (provider.kind !== preset.protocol) return false
  const presetId = preset.providerId.trim()
  if (presetId && provider.id === presetId) return true
  const host = preset.hostIncludes.trim()
  if (!host) return false
  return (provider.baseUrl || '').toLowerCase().includes(host)
}

function presetForProvider(
  provider: AiProviderConfig,
): ByokPresetCatalogEntry | undefined {
  return BYOK_PRESETS.find((preset) => matchesByokPreset(provider, preset))
}

function remapPresetModelId(
  modelId: string,
  providerId: string | undefined,
): string {
  return remapRetiredByokModelId(modelId, providerId, BYOK_PRESETS)
}

function ensureKnownVisionCategory(
  modelId: string,
  cats: ModelCategoryId[],
  visionId: string,
  providerId: string,
): ModelCategoryId[] {
  if (
    !visionId ||
    remapPresetModelId(modelId, providerId) !== visionId ||
    cats.includes('visual_understanding')
  ) {
    return cats
  }
  return [...cats, 'visual_understanding']
}

function refreshByokModelRate(
  modelId: string,
  prev: ModelRateCny | undefined,
  fallback?: ModelRateCny,
): ModelRateCny | undefined {
  if (prev && isValidModelRateCny(prev) && !isStaleShippedPresetRate(modelId, prev)) {
    const def = DEFAULT_MODEL_RATES_CNY[modelId]
    if (!prev.peak && def?.peak) {
      return { ...prev, peak: { ...def.peak } }
    }
    return prev
  }
  return fallback ?? DEFAULT_MODEL_RATES_CNY[modelId]
}

function withRemappedPresetModelIds(
  models: AiModelConfig[],
  providerId: string,
): AiModelConfig[] {
  const out: AiModelConfig[] = []
  const seen = new Set<string>()
  for (const m of models) {
    const id = remapPresetModelId(m.id, providerId)
    if (seen.has(id)) continue
    seen.add(id)
    out.push(id === m.id ? m : { ...m, id })
  }
  return out
}

function mergeByokModels(
  template: AiModelConfig[],
  existing: AiModelConfig[],
  providerId: string,
  visionId: string,
  wireKind: 'chat_completions' | 'messages',
): AiModelConfig[] {
  const remapped = withRemappedPresetModelIds(existing, providerId)
  const byId = new Map(remapped.map((m) => [m.id, m]))
  const out: AiModelConfig[] = template.map((t) => {
    const prev = byId.get(t.id)
    if (!prev) return t
    return {
      ...t,
      billingEnabled: prev.billingEnabled,
      billingMethod: prev.billingMethod,
      ratesCny: refreshByokModelRate(t.id, prev.ratesCny, t.ratesCny),
      categories: ensureKnownVisionCategory(
        t.id,
        upgradeLanguageClassCategories(
          normalizeModelCategories(
            prev.categories,
            byokCategoriesForModel(t.id),
          ),
          wireKind,
        ),
        visionId,
        providerId,
      ),
      label: prev.label || t.label,
    }
  })
  for (const m of remapped) {
    if (!out.some((x) => x.id === m.id)) {
      out.push({
        ...m,
        ratesCny: refreshByokModelRate(m.id, m.ratesCny, m.ratesCny),
        categories: ensureKnownVisionCategory(
          m.id,
          upgradeLanguageClassCategories(
            normalizeModelCategories(
              m.categories,
              byokCategoriesForModel(m.id),
            ),
            wireKind,
          ),
          visionId,
          providerId,
        ),
      })
    }
  }
  return out
}

/** Remap retired ids, vision categories, and stale rates for every shipped preset provider. */
export function ensureDefaultByokModels(
  providers: AiProviderConfig[],
): AiProviderConfig[] {
  return providers.map((p) => {
    const preset = presetForProvider(p)
    if (!preset) return p
    const visionId = preset.visionModel
    const visionDefaults = visionId ? defaultByokModels([visionId])[0] : undefined
    const models: AiModelConfig[] = withRemappedPresetModelIds(
      p.models,
      p.id,
    ).map((m) => {
      const next: AiModelConfig = {
        ...m,
        categories: ensureKnownVisionCategory(
          m.id,
          upgradeLanguageClassCategories(
            normalizeModelCategories(
              m.categories,
              byokCategoriesForModel(m.id),
            ),
            preset.protocol,
          ),
          visionId,
          p.id,
        ),
      }
      const rate = refreshByokModelRate(
        m.id,
        m.ratesCny,
        DEFAULT_MODEL_RATES_CNY[m.id] ?? m.ratesCny,
      )
      if (rate) next.ratesCny = rate
      return next
    })
    if (visionDefaults && visionId && !models.some((m) => m.id === visionId)) {
      const billingEnabled = p.models.some((m) => m.billingEnabled)
      models.push({ ...visionDefaults, billingEnabled })
    }
    return { ...p, models }
  })
}

export function normalizeProviders(
  raw: unknown,
  includeOfficial: boolean,
): AiProviderConfig[] {
  const list: AiProviderConfig[] = []
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const p = normalizeProvider(item)
      if (!p) continue
      if (p.kind === 'pocket_official' && !includeOfficial) continue
      list.push(p)
    }
  }
  const hasOfficial = list.some((p) => p.kind === 'pocket_official')
  const hasByok = list.some((p) => isByokHttpProvider(p))
  const hasOnDevice = list.some((p) => p.kind === 'ondevice')
  if (includeOfficial && !hasOfficial) {
    list.unshift(createOfficialProvider())
  }
  if (!hasByok) {
    list.push(createByokProvider({}))
  }
  if (!hasOnDevice) {
    list.push(createOnDeviceProvider())
  }
  // Ensure single official / ondevice; keep all BYOK HTTP providers
  const official = list.filter((p) => p.kind === 'pocket_official')
  const byok = list.filter((p) => isByokHttpProvider(p))
  const ondevice = list.filter((p) => p.kind === 'ondevice')
  const od = ondevice[0] || createOnDeviceProvider()
  if (includeOfficial) {
    return ensureDefaultByokModels([
      official[0] || createOfficialProvider(),
      ...byok,
      od,
    ])
  }
  return ensureDefaultByokModels([
    ...(byok.length ? byok : [createByokProvider({})]),
    od,
  ])
}

export function normalizeEffortBindings(
  raw: unknown,
  providers: AiProviderConfig[],
): Record<EffortModelTier, EffortBinding> {
  const firstByok =
    providers.find((p) => isByokHttpProvider(p)) || providers[0]
  const official = providers.find((p) => p.kind === 'pocket_official')
  const defaultBinding = (preferOfficial: boolean): EffortBinding => {
    if (preferOfficial && official?.models[0]) {
      return {
        providerId: official.id,
        modelId: official.models[0].id || DEFAULT_OFFICIAL_AI_MODEL,
      }
    }
    const p = firstByok || official
    return {
      providerId: p?.id || DEFAULT_BYOK_PROVIDER_ID,
      modelId: p?.models[0]?.id || DEFAULT_EFFORT_MODEL,
    }
  }
  const src =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>)
      : ({} as Record<string, unknown>)
  const out = {} as Record<EffortModelTier, EffortBinding>
  for (const tier of EFFORT_TIERS) {
    const item = src[tier]
    let binding: EffortBinding | null = null
    if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>
      const providerId =
        typeof o.providerId === 'string' ? o.providerId.trim() : ''
      const rawModelId = typeof o.modelId === 'string' ? o.modelId.trim() : ''
      const modelId = remapPresetModelId(rawModelId, providerId)
      const provider = findProvider(providers, providerId)
      if (provider && findModel(provider, modelId)) {
        binding = { providerId, modelId }
      }
    }
    // Prefer official for turbo/standard when available
    out[tier] =
      binding ||
      defaultBinding(Boolean(official) && (tier === 'turbo' || tier === 'standard'))
  }
  return out
}

/** Resolve binding for a tier; throws if provider/model missing. */
export function resolveEffortBinding(
  settings: ApiSettings,
  effortTier: EffortModelTier,
): { provider: AiProviderConfig; model: AiModelConfig; binding: EffortBinding } {
  const binding = settings.effortBindings[effortTier]
  const provider = findProvider(settings.providers, binding.providerId)
  if (!provider) {
    throw new Error(`AI provider not found: ${binding.providerId}`)
  }
  const model = findModel(provider, binding.modelId)
  if (!model) {
    throw new Error(
      `AI model not found: ${binding.modelId} @ ${binding.providerId}`,
    )
  }
  return { provider, model, binding }
}

/** Project legacy flat fields from standard-tier binding. */
export function projectLegacyFields(settings: {
  providers: AiProviderConfig[]
  effortBindings: Record<EffortModelTier, EffortBinding>
}): Pick<
  ApiSettings,
  | 'baseUrl'
  | 'apiKey'
  | 'model'
  | 'aiTransport'
  | 'models'
  | 'effortModels'
  | 'modelRatesCny'
  | 'trackCostCny'
> {
  const binding = settings.effortBindings.standard
  const bound =
    findProvider(settings.providers, binding.providerId) ||
    settings.providers.find((p) => isByokHttpProvider(p)) ||
    settings.providers[0]
  const keepOnDevice =
    bound?.kind === 'ondevice' && isStudioOnDeviceModel(binding.modelId)
  const provider = keepOnDevice
    ? bound
    : bound?.kind === 'ondevice'
      ? settings.providers.find((p) => p.kind === 'pocket_official') ||
        settings.providers.find((p) => isByokHttpProvider(p)) ||
        bound
      : bound
  const modelId = keepOnDevice
    ? binding.modelId
    : (provider && findModel(provider, binding.modelId)?.id) ||
      provider?.models[0]?.id ||
      DEFAULT_EFFORT_MODEL
  const rates: Record<string, ModelRateCny> = { ...DEFAULT_MODEL_RATES_CNY }
  let anyBilling = false
  for (const p of settings.providers) {
    for (const m of p.models) {
      if (m.billingEnabled) anyBilling = true
      if (m.ratesCny && isValidModelRateCny(m.ratesCny)) {
        rates[m.id] = m.ratesCny
      }
    }
  }
  const effortModels = {} as Record<EffortModelTier, string>
  for (const tier of EFFORT_TIERS) {
    effortModels[tier] = settings.effortBindings[tier].modelId
  }
  const models = provider?.models.map((m) => m.id) || [...DEFAULT_MODELS]
  return {
    baseUrl: isByokHttpProvider(provider) ? provider.baseUrl || '' : '',
    apiKey: isByokHttpProvider(provider) ? provider.apiKey || '' : '',
    model: modelId,
    aiTransport:
      provider?.kind === 'pocket_official'
        ? 'pocket_proxy'
        : provider?.kind === 'ondevice'
          ? 'ondevice'
          : 'byok',
    models,
    effortModels,
    modelRatesCny: rates,
    trackCostCny: anyBilling,
  }
}

/**
 * Migrate legacy ApiSettings blob (pre-providers) into multi-provider shape.
 */
export function migrateLegacyApiSettings(
  parsed: Record<string, unknown>,
  includeOfficial: boolean,
): {
  providers: AiProviderConfig[]
  effortBindings: Record<EffortModelTier, EffortBinding>
} {
  if (Array.isArray(parsed.providers) && parsed.providers.length) {
    const providers = normalizeProviders(parsed.providers, includeOfficial)
    const effortBindings = normalizeEffortBindings(
      parsed.effortBindings,
      providers,
    )
    return { providers, effortBindings }
  }

  const baseUrl =
    typeof parsed.baseUrl === 'string'
      ? parsed.baseUrl
      : defaultByokPreset.baseUrl
  const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : ''
  const model =
    typeof parsed.model === 'string' && parsed.model.trim()
      ? parsed.model.trim()
      : DEFAULT_EFFORT_MODEL
  const modelsList = Array.isArray(parsed.models)
    ? parsed.models.filter((x): x is string => typeof x === 'string')
    : [...DEFAULT_MODELS]
  if (!modelsList.includes(model)) modelsList.push(model)
  const rates =
    parsed.modelRatesCny && typeof parsed.modelRatesCny === 'object'
      ? (parsed.modelRatesCny as Record<string, ModelRateCny>)
      : undefined
  const trackCost = parsed.trackCostCny !== false
  const byok = createByokProvider({
    baseUrl,
    apiKey,
    models: modelsList.length ? modelsList : [...DEFAULT_MODELS],
    rates,
    billingEnabled: trackCost,
  })
  const providers = includeOfficial
    ? [createOfficialProvider(), byok, createOnDeviceProvider()]
    : [byok, createOnDeviceProvider()]
  const official = providers.find((p) => p.kind === 'pocket_official')
  const transport = parsed.aiTransport === 'pocket_proxy' ? 'pocket_proxy' : 'byok'
  const rawEffort =
    parsed.effortModels && typeof parsed.effortModels === 'object'
      ? (parsed.effortModels as Record<string, unknown>)
      : {}

  const effortBindings = {} as Record<EffortModelTier, EffortBinding>
  for (const tier of EFFORT_TIERS) {
    const mid =
      typeof rawEffort[tier] === 'string'
        ? String(rawEffort[tier]).trim()
        : ''
    if (transport === 'pocket_proxy' && official) {
      const oid =
        mid && findModel(official, mid)
          ? mid
          : official.models[0]?.id || DEFAULT_OFFICIAL_AI_MODEL
      effortBindings[tier] = { providerId: official.id, modelId: oid }
      continue
    }
    if (mid && findModel(byok, mid)) {
      effortBindings[tier] = { providerId: byok.id, modelId: mid }
      continue
    }
    if (
      official &&
      (tier === 'turbo' || tier === 'standard') &&
      includeOfficial
    ) {
      effortBindings[tier] = {
        providerId: official.id,
        modelId: official.models[0]?.id || DEFAULT_OFFICIAL_AI_MODEL,
      }
    } else {
      effortBindings[tier] = {
        providerId: byok.id,
        modelId: byok.models[0]?.id || DEFAULT_EFFORT_MODEL,
      }
    }
  }
  return { providers, effortBindings }
}

export function isCloudBuildForAi(): boolean {
  try {
    const base = (
      import.meta as ImportMeta & { env?: Record<string, unknown> }
    ).env?.VITE_CLOUD_API_BASE
    return typeof base === 'string' && Boolean(base.trim())
  } catch {
    return false
  }
}
