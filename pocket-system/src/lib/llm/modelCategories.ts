/**
 * Model capability taxonomy (catalog / filter skeleton).
 * Runtime: language splits into llm (Studio) + slm (on-device chat).
 * Other groups are reserved — not wired to APIs yet.
 */

import { listVisibleAiGenerations } from '../capability/contributions.ts'
import { isDefaultByokVisionFamily } from './presets.generated.ts'

/** Generation category labels from create-* host-units (i18n guard). */
export const PLUGIN_GENERATION_CATEGORY_LABEL_KEYS = [
  'settings.ai.category.imageGeneration',
  'settings.ai.category.videoGeneration',
  'settings.ai.category.mesh3d',
  'settings.ai.category.audio',
] as const

export const MODEL_CATEGORY_IDS = [
  'language',
  'llm',
  'slm',
  'visual_understanding',
  'tool_use',
  'image_generation',
  'video_generation',
  'mesh_3d',
  'embedding',
  'audio',
] as const

export type ModelCategoryId = (typeof MODEL_CATEGORY_IDS)[number]

/** ConfigSet capability → required model category. */
export const CAPABILITY_REQUIRED_CATEGORY: Record<string, ModelCategoryId> = {
  text: 'llm',
  chat: 'language',
  slm: 'slm',
  visual_understanding: 'visual_understanding',
  image_generation: 'image_generation',
  video_generation: 'video_generation',
  mesh_3d: 'mesh_3d',
  speech_synthesis: 'audio',
}

/** Groups shown in future catalog filters (order stable). */
export const MODEL_CATEGORY_GROUPS: ReadonlyArray<{
  id: ModelCategoryId
  /** i18n key under settings.ai.category.* */
  labelKey: string
  runtimeWired: boolean
}> = [
  {
    id: 'language',
    labelKey: 'settings.ai.category.language',
    runtimeWired: true,
  },
  {
    id: 'llm',
    labelKey: 'settings.ai.category.llm',
    runtimeWired: true,
  },
  {
    id: 'slm',
    labelKey: 'settings.ai.category.slm',
    runtimeWired: true,
  },
  // visual_understanding stays an internal category (routing / vision guard)
  // but is not listed in the model settings UI: most chat models now take
  // images, so users should not have to tick it specially. See
  // listedModelCategoryGroups() — the checkbox list is the only UI surface.
  {
    id: 'tool_use',
    labelKey: 'settings.ai.category.toolUse',
    runtimeWired: true,
  },
  {
    id: 'embedding',
    labelKey: 'settings.ai.category.embedding',
    runtimeWired: false,
  },
]

const CATEGORY_SET = new Set<string>(MODEL_CATEGORY_IDS)

export function isModelCategoryId(value: unknown): value is ModelCategoryId {
  return typeof value === 'string' && CATEGORY_SET.has(value)
}

/** Static groups plus generation categories whose plugin is on. */
export function listedModelCategoryGroups(): typeof MODEL_CATEGORY_GROUPS {
  const extra: Array<(typeof MODEL_CATEGORY_GROUPS)[number]> = []
  const seen = new Set(MODEL_CATEGORY_GROUPS.map((group) => group.id))
  for (const row of listVisibleAiGenerations()) {
    const id = row.categoryId
    const labelKey = row.categoryLabelKey
    if (!id || !labelKey || !isModelCategoryId(id) || seen.has(id)) continue
    seen.add(id)
    extra.push({ id, labelKey, runtimeWired: false })
  }
  return [...MODEL_CATEGORY_GROUPS, ...extra]
}

/** Normalize raw categories; empty/invalid → defaultLanguageOnly. */
export function normalizeModelCategories(
  raw: unknown,
  fallback: ModelCategoryId[] = ['language'],
): ModelCategoryId[] {
  if (!Array.isArray(raw)) return [...fallback]
  const out: ModelCategoryId[] = []
  for (const item of raw) {
    if (isModelCategoryId(item) && !out.includes(item)) out.push(item)
  }
  return out.length ? out : [...fallback]
}

export function modelHasCategory(
  categories: readonly ModelCategoryId[] | undefined,
  id: ModelCategoryId,
): boolean {
  return Array.isArray(categories) && categories.includes(id)
}

/** Default BYOK chat models: programming LLM + tools. */
export function defaultByokModelCategories(): ModelCategoryId[] {
  return ['language', 'llm', 'tool_use']
}

/** Default preset vision model: BYOK chat, plus image input. */
export function defaultByokVisionModelCategories(): ModelCategoryId[] {
  return ['language', 'llm', 'visual_understanding', 'tool_use']
}

export function byokCategoriesForModel(modelId: string): ModelCategoryId[] {
  return isDefaultByokVisionFamily(modelId)
    ? defaultByokVisionModelCategories()
    : defaultByokModelCategories()
}

/**
 * Official proxy models: programming LLM + visual + tools
 * (Qwen multimodal via pocket_proxy / sidecar path).
 */
export function defaultOfficialModelCategories(): ModelCategoryId[] {
  return ['language', 'llm', 'visual_understanding', 'tool_use']
}

export function defaultOnDeviceModelCategories(
  extra: readonly ModelCategoryId[] = [],
): ModelCategoryId[] {
  const out: ModelCategoryId[] = ['slm']
  for (const id of extra) {
    if (id !== 'slm' && id !== 'language' && id !== 'llm' && !out.includes(id)) {
      out.push(id)
    }
  }
  return out
}

/**
 * Promote legacy `language` (no slm) → llm; pin on-device rows to slm.
 */
export function upgradeLanguageClassCategories(
  cats: readonly ModelCategoryId[],
  kind: 'pocket_official' | 'chat_completions' | 'messages' | 'ondevice',
): ModelCategoryId[] {
  if (kind === 'ondevice') {
    return defaultOnDeviceModelCategories(
      cats.filter((c) => c === 'visual_understanding'),
    )
  }
  const out = [...cats]
  if (out.includes('language') && !out.includes('slm') && !out.includes('llm')) out.push('llm')
  return out
}

/** text=LLM (reject slm-only); chat=dialogue language; slm requires slm. */
export function modelMatchesCapability(
  categories: readonly ModelCategoryId[] | undefined,
  capability: string,
): boolean {
  const cats = Array.isArray(categories) ? categories : []
  if (capability === 'text') {
    if (cats.includes('slm') && !cats.includes('llm')) return false
    return cats.includes('llm') || cats.includes('language')
  }
  if (capability === 'chat') {
    if (cats.includes('slm') && !cats.includes('language') && !cats.includes('llm')) {
      return false
    }
    return cats.includes('language') || cats.includes('llm')
  }
  if (capability === 'slm') {
    return cats.includes('slm')
  }
  const need = CAPABILITY_REQUIRED_CATEGORY[capability]
  return Boolean(need && cats.includes(need))
}

export function languageModelsOnly<T extends { categories?: ModelCategoryId[] }>(
  models: T[],
): T[] {
  return models.filter((m) => modelHasCategory(m.categories, 'language'))
}
