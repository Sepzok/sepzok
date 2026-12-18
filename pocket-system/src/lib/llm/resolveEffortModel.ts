import type {
  ApiSettings,
  EffortModelTier,
  LlmCapabilityId,
} from '../../types'
import {
  ensureConfigSets,
  projectEffortBindingsFromConfigSets,
  resolveLocalBinding,
} from './configSets.ts'
import { adoptOwnAiIfOfficialUnavailable } from './officialCatalog.ts'
import {
  DEFAULT_EFFORT_MODEL,
  DEFAULT_MODELS,
} from './presets.generated.ts'

export {
  DEFAULT_EFFORT_MODEL,
  DEFAULT_MODELS,
  DEEPSEEK_FLASH_MODEL,
  DEEPSEEK_PRO_MODEL,
  DEEPSEEK_VISION_MODEL,
  isDeepSeekFlashFamily,
  LEGACY_DEEPSEEK_MODEL_ALIASES,
  remapRetiredDeepSeekModelId,
} from './presets.generated.ts'

export const DEFAULT_EFFORT_MODELS: Record<EffortModelTier, string> = {
  turbo: DEFAULT_EFFORT_MODEL,
  standard: DEFAULT_EFFORT_MODEL,
  siege: DEFAULT_EFFORT_MODEL,
  uncapped: DEFAULT_EFFORT_MODEL,
}

const EFFORT_TIERS: EffortModelTier[] = [
  'turbo',
  'standard',
  'siege',
  'uncapped',
]

export function isEffortModelTier(value: unknown): value is EffortModelTier {
  return (
    value === 'turbo' ||
    value === 'standard' ||
    value === 'siege' ||
    value === 'uncapped'
  )
}

/** 去空、去重（保序）、规范化 id */
export function normalizeModelsList(
  raw: unknown,
  fallbackModel: string,
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (id: string) => {
    const key = id.trim()
    if (!key || seen.has(key)) return
    seen.add(key)
    out.push(key)
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') push(item)
    }
  }
  if (out.length === 0) {
    for (const id of DEFAULT_MODELS) push(id)
  }
  const fb = fallbackModel.trim()
  if (fb) push(fb)
  return out
}

export function normalizeEffortModels(
  raw: unknown,
  models: string[],
  fallbackModel: string,
): Record<EffortModelTier, string> {
  const catalog = new Set(models)
  const pick = (candidate: unknown): string => {
    if (typeof candidate === 'string') {
      const id = candidate.trim()
      if (id && catalog.has(id)) return id
    }
    if (catalog.has(DEFAULT_EFFORT_MODEL)) return DEFAULT_EFFORT_MODEL
    const fb = fallbackModel.trim()
    if (fb && catalog.has(fb)) return fb
    return models[0] || DEFAULT_EFFORT_MODEL
  }
  const src =
    raw && typeof raw === 'object'
      ? (raw as Record<string, unknown>)
      : ({} as Record<string, unknown>)
  const out = { ...DEFAULT_EFFORT_MODELS }
  for (const tier of EFFORT_TIERS) {
    out[tier] = pick(src[tier] ?? DEFAULT_EFFORT_MODELS[tier])
  }
  return out
}

/** 按运行档解析实际请求 model */
export function resolveEffortModel(
  settings: ApiSettings,
  effortTier: EffortModelTier,
): string {
  if (settings.effortBindings?.[effortTier]) {
    return settings.effortBindings[effortTier].modelId
  }
  const models = normalizeModelsList(settings.models, settings.model)
  const map = normalizeEffortModels(
    settings.effortModels,
    models,
    settings.model,
  )
  return map[effortTier]
}

/**
 * Resolve settings for an effort tier (default capability=text):
 * uses local default configSet when present.
 */
export function withResolvedModel(
  settings: ApiSettings,
  effortTier: EffortModelTier,
  capability: LlmCapabilityId = 'text',
): ApiSettings {
  settings = adoptOwnAiIfOfficialUnavailable(settings)
  const configSets = ensureConfigSets(settings)
  const syncedBindings = projectEffortBindingsFromConfigSets(configSets)
  const base = {
    ...settings,
    configSets,
    effortBindings: syncedBindings,
  }
  const resolved = resolveLocalBinding(base, capability, effortTier)
  return {
    ...base,
    model: resolved.modelId,
    aiTransport: resolved.aiTransport,
    effortTier,
    capability,
    baseUrl: resolved.baseUrl,
    apiKey: resolved.apiKey,
  }
}
