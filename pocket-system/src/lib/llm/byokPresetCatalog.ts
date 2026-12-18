import type { AiProviderConfig } from '../../types'
import { defaultByokModels } from './defaultByokModels.ts'

export type ByokPresetProtocol = 'chat_completions' | 'messages'

/** One installed `ai.preset` plugin, as emitted into the generated catalog. */
export type ByokPresetCatalogEntry = {
  pluginId: string
  default: boolean
  providerId: string
  name: string
  baseUrl: string
  hostIncludes: string
  protocol: ByokPresetProtocol
  models: readonly string[]
  defaultModel: string
  visionModel: string
  proModel: string
  aliases: Readonly<Record<string, string>>
}

export type ByokProtocolModelDefaults = {
  chat_completions: readonly string[]
  messages: readonly string[]
}

/** Custom connections have no vendor model list until the user adds one. */
export const EMPTY_BYOK_PROTOCOL_MODELS: ByokProtocolModelDefaults = {
  chat_completions: [],
  messages: [],
}

function assertPresetProtocol(protocol: string): asserts protocol is ByokPresetProtocol {
  if (protocol !== 'chat_completions' && protocol !== 'messages') {
    throw new Error(`preset protocol is not registered: ${protocol}`)
  }
}

/** Host shown under a preset row. An unparseable address yields no host label. */
export function byokPresetHostLabel(baseUrl: string): string {
  const trimmed = baseUrl.trim()
  if (!trimmed) return ''
  try {
    return new URL(trimmed).hostname
  } catch {
    return ''
  }
}

/**
 * Presets whose plugin is in this build, default preset first, then by name.
 * A plugin id the build did not bundle is absent.
 */
export function visibleByokPresets(
  presets: readonly ByokPresetCatalogEntry[],
  bundled: (pluginId: string) => boolean,
): ByokPresetCatalogEntry[] {
  return presets
    .filter((preset) => preset.pluginId.trim() !== '' && bundled(preset.pluginId))
    .sort((a, b) => {
      if (a.default !== b.default) return a.default ? -1 : 1
      return a.name.localeCompare(b.name, 'en')
    })
}

export function isCustomByokProvider(
  providerId: string,
  presets: readonly Pick<ByokPresetCatalogEntry, 'providerId'>[],
): boolean {
  return !presets.some((preset) => preset.providerId === providerId)
}

export function providerFromByokPreset(preset: ByokPresetCatalogEntry): AiProviderConfig {
  const providerId = preset.providerId.trim()
  if (!providerId) throw new Error('preset providerId is empty')
  assertPresetProtocol(preset.protocol)
  return {
    id: providerId,
    kind: preset.protocol,
    name: preset.name,
    baseUrl: preset.baseUrl.replace(/\/$/, ''),
    apiKey: '',
    models: defaultByokModels([...preset.models]),
  }
}

/**
 * Open the preset's provider when it already exists. Otherwise append one.
 * An existing provider is returned unchanged, including its key, address, and models.
 */
export function ensureByokPresetProvider(
  providers: AiProviderConfig[],
  preset: ByokPresetCatalogEntry,
): { providers: AiProviderConfig[]; providerId: string; created: boolean } {
  const providerId = preset.providerId.trim()
  if (!providerId) throw new Error('preset providerId is empty')
  const existing = providers.find((provider) => provider.id === providerId)
  if (existing) {
    return { providers, providerId: existing.id, created: false }
  }
  return {
    providers: [...providers, providerFromByokPreset(preset)],
    providerId,
    created: true,
  }
}

function modelIds(provider: AiProviderConfig): string[] {
  return provider.models.map((model) => model.id)
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

/**
 * Change only the protocol and model ids that still match that protocol's defaults.
 * A filled service address, key, name, and any user-added model stay as they are.
 */
type PresetAliasSource = Pick<
  ByokPresetCatalogEntry,
  'providerId' | 'defaultModel' | 'aliases'
>

/** Retired model ids for one preset provider; empty id falls back to that preset's default. */
export function remapRetiredByokModelId(
  modelId: string,
  providerId: string | undefined,
  presets: readonly PresetAliasSource[],
): string {
  const trimmed = modelId.trim()
  if (!trimmed) {
    if (providerId) {
      const preset = presets.find((entry) => entry.providerId === providerId)
      if (preset?.defaultModel) return preset.defaultModel
    }
    const fallback = presets.find((entry) => entry.defaultModel)?.defaultModel
    return fallback ?? trimmed
  }
  if (providerId) {
    const preset = presets.find((entry) => entry.providerId === providerId)
    const mapped = preset?.aliases[trimmed]
    if (mapped) return mapped
  }
  return trimmed
}

export function switchByokProviderProtocol(
  provider: AiProviderConfig,
  nextKind: ByokPresetProtocol,
  defaults: ByokProtocolModelDefaults = EMPTY_BYOK_PROTOCOL_MODELS,
): AiProviderConfig {
  if (provider.kind !== 'chat_completions' && provider.kind !== 'messages') {
    throw new Error(`provider protocol cannot be switched: ${provider.kind}`)
  }
  if (provider.kind === nextKind) return provider
  const previousDefaults = defaults[provider.kind]
  const nextDefaults = defaults[nextKind]
  const models = sameIds(modelIds(provider), previousDefaults)
    ? defaultByokModels([...nextDefaults])
    : provider.models
  return {
    ...provider,
    kind: nextKind,
    name: provider.name,
    baseUrl: provider.baseUrl,
    apiKey: provider.apiKey,
    models,
  }
}
