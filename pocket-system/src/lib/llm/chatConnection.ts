import type { ApiSettings } from '../../types.ts'
import { isByokHttpProvider, ONDEVICE_PROVIDER_ID, POCKET_OFFICIAL_PROVIDER_ID } from './aiProviders.ts'
import { modelMatchesCapability, normalizeModelCategories } from './modelCategories.ts'

export function chatBinding(settings: ApiSettings) {
  return Object.values(settings.configSets ?? {}).find((set) => set.isDefault)?.bindings.chat?.standard
}

/** A saved chat binding owns its entire connection. A missing key never
 * authorizes using a different provider, even when another key is saved. */
export function ownChatConnection(settings: ApiSettings) {
  const providers = (settings.providers ?? []).filter(isByokHttpProvider)
  const chat = chatBinding(settings)
  const studio = settings.effortBindings?.standard
  const own = (id?: string) => id && id !== POCKET_OFFICIAL_PROVIDER_ID && id !== ONDEVICE_PROVIDER_ID
  const ref = own(chat?.providerId) ? chat : own(studio?.providerId) ? studio : undefined
  const keyed = providers.filter((provider) => provider.apiKey?.trim())
  const provider = ref ? providers.find((p) => p.id === ref.providerId)
    : keyed.length === 1 ? keyed[0] : undefined
  if (!provider?.apiKey?.trim()) return null
  const model = provider.models.find((entry) =>
    (!ref || entry.id === ref.modelId) &&
    modelMatchesCapability(normalizeModelCategories(entry.categories), 'chat'))
  if (!model) return null
  const baseUrl = model.baseUrl?.trim() || provider.baseUrl?.trim()
  if (!baseUrl) return null
  return {
    binding: { providerId: provider.id, modelId: model.id },
    baseUrl: baseUrl.replace(/\/$/, ''),
    apiKey: provider.apiKey.trim(),
  }
}

export function ownChatSettings(settings: ApiSettings): ApiSettings {
  const connection = ownChatConnection(settings)
  if (!connection) {
    return { ...settings, capability: 'chat', aiTransport: 'byok', baseUrl: '', apiKey: '', model: '' }
  }
  const { binding, baseUrl, apiKey } = connection
  return {
    ...settings, capability: 'chat', aiTransport: 'byok', baseUrl, apiKey,
    model: binding.modelId, effortTier: 'standard',
    effortBindings: { ...settings.effortBindings, standard: binding },
  }
}
