/** Kernel boot has no preset plugins. Shipping builds use presets.generated.ts. */

const emptyPreset = {
  default: false,
  providerId: '',
  name: '',
  baseUrl: '',
  hostIncludes: '',
  protocol: 'chat_completions' as const,
  models: [] as string[],
  defaultModel: '',
  visionModel: '',
  proModel: '',
  aliases: {} as Record<string, string>,
}

export const preset = emptyPreset
export const anthropicPreset = { ...emptyPreset, protocol: 'messages' as const }
export const BYOK_PRESETS: readonly [] = []
export const DEFAULT_ANTHROPIC_PROVIDER_ID = ''
export const ANTHROPIC_DEFAULT_MODEL = ''
export const DEFAULT_ANTHROPIC_MODELS: string[] = []
export const DEEPSEEK_FLASH_MODEL = ''
export const DEEPSEEK_PRO_MODEL = ''
export const DEFAULT_EFFORT_MODEL = ''
export const DEEPSEEK_VISION_MODEL = ''
export const DEFAULT_MODELS: string[] = []
export const LEGACY_DEEPSEEK_MODEL_ALIASES: Record<string, string> = {}

export function remapRetiredDeepSeekModelId(modelId: string): string {
  return modelId.trim()
}

export const remapRetiredPresetModelId = remapRetiredDeepSeekModelId

export function isDeepSeekFlashFamily(_modelId: string): boolean {
  return false
}

export const isDefaultByokVisionFamily = isDeepSeekFlashFamily
