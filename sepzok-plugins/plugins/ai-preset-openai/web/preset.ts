import manifest from '../plugin.json' with { type: 'json' }

/** Values come from this plugin's manifest. Not the default BYOK preset. */
export const openaiPreset = manifest.preset

export const DEFAULT_OPENAI_PROVIDER_ID = openaiPreset.providerId
export const OPENAI_DEFAULT_MODEL = openaiPreset.defaultModel
export const DEFAULT_OPENAI_MODELS: string[] = [...openaiPreset.models]
