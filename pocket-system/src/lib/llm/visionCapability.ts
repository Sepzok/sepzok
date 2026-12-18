import { isByokHttpProviderKind } from './protocolWireRegistry.ts'
import { isDefaultByokVisionFamily } from './presets.generated.ts'
import type { ApiSettings } from '../../types'
import {
  findModel,
  findProvider,
  modelHasCategory,
} from './aiProviders.ts'
import { modelHasVision, ONDEVICE_MODELS } from './ondevice/catalog.ts'

/**
 * Whether the active target model can accept OpenAI multimodal image_url parts.
 *
 * Primary signal: model.categories includes `visual_understanding`.
 *
 * Legacy fallback when categories are missing:
 * - pocket_proxy → true
 * - the default preset vision family → true
 * - every other target → false
 */
export function providerSupportsVision(settings: ApiSettings): boolean {
  // SLM / on-device chat: only the selected pack, never official cloud as a stand-in.
  if (settings.capability === 'slm' || settings.aiTransport === 'ondevice') {
    const modelId = String(settings.model || '').trim()
    return modelHasVision(ONDEVICE_MODELS.find((m) => m.id === modelId))
  }

  const fromCategories = visionFromProviderCatalog(settings)
  if (fromCategories !== null) return fromCategories

  if (settings.aiTransport === 'pocket_proxy') return true

  const model = (settings.model || '').toLowerCase().trim()
  return isDefaultByokVisionFamily(model)
}

/**
 * @returns true/false when catalog categories resolve; null if unknown.
 */
function visionFromProviderCatalog(settings: ApiSettings): boolean | null {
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

  if (!model.categories || model.categories.length === 0) return null
  return modelHasCategory(model.categories, 'visual_understanding')
}
