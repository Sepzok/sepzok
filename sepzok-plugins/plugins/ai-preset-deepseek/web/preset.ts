import manifest from '../plugin.json' with { type: 'json' }

export type ByokPreset = {
  default: boolean
  providerId: string
  name: string
  baseUrl: string
  hostIncludes: string
  protocol: 'chat_completions' | 'messages'
  models: string[]
  defaultModel: string
  visionModel: string
  proModel: string
  aliases: Record<string, string>
}

/** Values come from this plugin's manifest. */
export const preset = manifest.preset as ByokPreset

export const DEEPSEEK_FLASH_MODEL = preset.defaultModel
export const DEEPSEEK_PRO_MODEL = preset.proModel
export const DEFAULT_EFFORT_MODEL = preset.defaultModel
/** Flash is natively multimodal; retired vision-exp routes here. */
export const DEEPSEEK_VISION_MODEL = preset.visionModel

export const DEFAULT_MODELS: string[] = [...preset.models]

/** Retired names still accepted by the API; bill and bind as the default model. */
export const LEGACY_DEEPSEEK_MODEL_ALIASES: Record<string, string> = preset.aliases

export function remapRetiredDeepSeekModelId(modelId: string): string {
  const trimmed = modelId.trim()
  if (!trimmed) return preset.defaultModel
  return preset.aliases[trimmed] ?? trimmed
}

export const remapRetiredPresetModelId = remapRetiredDeepSeekModelId

export function isDeepSeekFlashFamily(modelId: string): boolean {
  return remapRetiredDeepSeekModelId(modelId) === preset.defaultModel
}

export const isDefaultByokVisionFamily = isDeepSeekFlashFamily
