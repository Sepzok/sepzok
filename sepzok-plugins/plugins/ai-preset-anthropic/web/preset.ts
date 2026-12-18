import manifest from '../plugin.json' with { type: 'json' }

/** Values come from this plugin's manifest. Not the default BYOK preset. */
export const anthropicPreset = manifest.preset

export const DEFAULT_ANTHROPIC_PROVIDER_ID = anthropicPreset.providerId
export const ANTHROPIC_DEFAULT_MODEL = anthropicPreset.defaultModel
export const DEFAULT_ANTHROPIC_MODELS: string[] = [...anthropicPreset.models]
