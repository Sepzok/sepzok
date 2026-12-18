import { isByokHttpProviderKind } from './protocolWireRegistry.ts'
import type { AiModelConfig, AiProviderConfig, ApiSettings } from '../../types'
import {
  findModel,
  findProvider,
  modelHasCategory,
} from './aiProviders.ts'

/**
 * Whether the active target model can accept OpenAI tools / tool_choice.
 *
 * Priority:
 * 1. model.supportsTools boolean (explicit)
 * 2. categories includes `tool_use` → true
 * 3. categories includes `language` (legacy chat models) → true
 * 4. non-empty categories without the above → false (embedding/media-only)
 * 5. missing catalog → legacy true for chat transports (keep Studio working)
 */
export function providerSupportsTools(settings: ApiSettings): boolean {
  const fromCatalog = toolsFromProviderCatalog(settings)
  if (fromCatalog !== null) return fromCatalog
  return true
}

/**
 * @returns true/false when catalog resolves; null if unknown.
 */
function toolsFromProviderCatalog(settings: ApiSettings): boolean | null {
  const resolved = resolveStandardModel(settings)
  if (!resolved) return null
  const { model } = resolved
  if (model.supportsTools === false) return false
  if (model.supportsTools === true) return true

  if (!model.categories || model.categories.length === 0) return null
  if (modelHasCategory(model.categories, 'tool_use')) return true
  if (modelHasCategory(model.categories, 'slm')) return false
  if (modelHasCategory(model.categories, 'llm')) return true
  // Grandfather chat models saved before llm / tool_use existed.
  if (modelHasCategory(model.categories, 'language')) return true
  return false
}

function resolveStandardModel(
  settings: ApiSettings,
): { provider: AiProviderConfig; model: AiModelConfig } | null {
  const providers = settings.providers
  if (!Array.isArray(providers) || !providers.length) return null

  const binding = settings.effortBindings?.standard
  let provider = binding
    ? findProvider(providers, binding.providerId)
    : undefined
  let modelId = binding?.modelId

  if (!provider) {
    provider =
      settings.aiTransport === 'pocket_proxy'
        ? providers.find((p) => p.kind === 'pocket_official')
        : providers.find(
            (p) => isByokHttpProviderKind(p.kind),
          )
  }
  if (!provider) return null

  if (!modelId) {
    modelId = settings.model || provider.models[0]?.id
  }
  const model = modelId ? findModel(provider, modelId) : provider.models[0]
  if (!model) return null
  return { provider, model }
}
