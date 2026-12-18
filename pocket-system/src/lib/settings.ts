import { isByokHttpProviderKind } from './llm/protocolWireRegistry.ts'
import type { ApiSettings, ModelRateCny } from '../types'
import { t } from './i18n/runtime.ts'
import {
  isCloudBuildForAi,
  migrateLegacyApiSettings,
  normalizeEffortBindings,
  normalizeProviders,
  projectLegacyFields,
  resolveEffortBinding,
} from './llm/aiProviders.ts'
import {
  DEFAULT_MODEL_RATES_CNY,
  isValidModelRateCny,
  mergeModelRatesCny,
} from './llm/cost.ts'
import {
  DEFAULT_EFFORT_MODELS,
  DEFAULT_MODELS,
} from './llm/resolveEffortModel.ts'
import {
  DEFAULT_EFFORT_MODEL,
  preset as defaultByokPreset,
  remapRetiredDeepSeekModelId,
} from './llm/presets.generated.ts'
import {
  configSetsFromEffortBindings,
  findDefaultConfigSetId,
  projectEffortBindingsFromConfigSets,
  seedVisualBindingsFromProviders,
  remapRetiredDeepSeekConfigSets,
} from './llm/configSets.ts'
import { peelOnDeviceFromLlmSlot } from './llm/languageSlots.ts'
import {
  adoptOwnAiIfOfficialUnavailable,
  parseOfficialLlmCatalog,
  setCachedOfficialCatalog,
} from './llm/officialCatalog.ts'
import { explicitDialogueProvider } from './llm/dialogueChoice.ts'
import { isOfficialAiProviderAvailable } from './cloud/serviceProfile.ts'
import { prefersOfficialCloud } from './cloud/preferOfficialCloud.ts'
import { loadOnDeviceLlmPrefs } from './llm/ondevice/prefs.ts'
import { hostSecretGet, hostSecretRemove, hostSecretSet } from './durableStore/secureKv.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from './hostStorage.ts'
import { rewriteOfficialAppId } from './officialAppIds.ts'

const STORAGE_KEY = 'sepzok.settings.v1'
const SEEDED_FROM_ENV_KEY = 'sepzok.settings.seededFromEnv'
export const BYOK_TO_OFFICIAL_MIGRATION_KEY = 'sepzok.ai.migratedByokToOfficial.v1'

export { LEGACY_DEEPSEEK_MODEL_ALIASES } from './llm/presets.generated.ts'

export function normalizeLlmModel(model: string): string {
  return remapRetiredDeepSeekModelId(model)
}

function fromEnv(): Partial<{ baseUrl: string; apiKey: string; model: string }> {
  const baseUrl = (import.meta.env.VITE_OPENAI_API_BASE as string | undefined)?.trim()
  const apiKey = (import.meta.env.VITE_OPENAI_API_KEY as string | undefined)?.trim()
  const model = (import.meta.env.VITE_OPENAI_MODEL as string | undefined)?.trim()
  const out: Partial<{ baseUrl: string; apiKey: string; model: string }> = {}
  if (baseUrl) out.baseUrl = baseUrl.replace(/\/$/, '')
  if (apiKey) out.apiKey = apiKey
  if (model) out.model = model
  return out
}

function assemble(settings: {
  providers: ApiSettings['providers']
  effortBindings: ApiSettings['effortBindings']
  configSets?: ApiSettings['configSets']
  officialCatalog?: ApiSettings['officialCatalog']
  aiTransport?: ApiSettings['aiTransport']
  aiTransportBeforeOnDevice?: ApiSettings['aiTransportBeforeOnDevice']
}): ApiSettings {
  const includeOfficial = isCloudBuildForAi()
  let providers = normalizeProviders(settings.providers, includeOfficial)
  let effortBindings = normalizeEffortBindings(
    settings.effortBindings,
    providers,
  )
  let configSets = settings.configSets
  if (configSets && Object.keys(configSets).length) {
    configSets = remapRetiredDeepSeekConfigSets(configSets, providers)
  }
  if (!configSets || !Object.keys(configSets).length) {
    configSets = configSetsFromEffortBindings(effortBindings)
  } else {
    try {
      findDefaultConfigSetId(configSets)
      effortBindings = projectEffortBindingsFromConfigSets(configSets)
    } catch {
      const keys = Object.keys(configSets)
      if (keys.length === 1) {
        const id = keys[0]!
        configSets = {
          [id]: { ...configSets[id]!, isDefault: true },
        }
        effortBindings = projectEffortBindingsFromConfigSets(configSets)
      } else {
        configSets = configSetsFromEffortBindings(effortBindings)
      }
    }
  }
  const peeled = peelOnDeviceFromLlmSlot({
    providers,
    effortBindings,
    configSets,
    ...projectLegacyFields({ providers, effortBindings }),
  })
  providers = peeled.providers
  effortBindings = peeled.effortBindings
  configSets = peeled.configSets || configSets
  const legacy = projectLegacyFields({ providers, effortBindings })
  const seededSets = seedVisualBindingsFromProviders(
    { providers, effortBindings, configSets, ...legacy },
    configSets,
  )
  return {
    providers,
    effortBindings,
    configSets: seededSets,
    ...legacy,
    ...(settings.officialCatalog
      ? { officialCatalog: settings.officialCatalog }
      : {}),
    ...(settings.aiTransport === 'off' ||
    settings.aiTransport === 'ondevice' ||
    settings.aiTransport === 'byok' ||
    settings.aiTransport === 'pocket_proxy'
      ? { aiTransport: settings.aiTransport }
      : {}),
    ...(settings.aiTransportBeforeOnDevice === 'byok' ||
    settings.aiTransportBeforeOnDevice === 'pocket_proxy'
      ? { aiTransportBeforeOnDevice: settings.aiTransportBeforeOnDevice }
      : {}),
  }
}

function hydrateOfficialCatalogCache(
  raw: ApiSettings['officialCatalog'] | undefined,
): void {
  if (!raw || typeof raw !== 'object') return
  const catalog = parseOfficialLlmCatalog(raw)
  if (catalog && !catalog.error) setCachedOfficialCatalog(catalog)
}

function defaultSettings(): ApiSettings {
  const migrated = migrateLegacyApiSettings(
    {
      baseUrl: defaultByokPreset.baseUrl,
      apiKey: '',
      model: defaultByokPreset.defaultModel,
      aiTransport: 'byok',
      models: [...DEFAULT_MODELS],
      effortModels: { ...DEFAULT_EFFORT_MODELS },
      modelRatesCny: { ...DEFAULT_MODEL_RATES_CNY },
      trackCostCny: true,
    },
    isCloudBuildForAi(),
  )
  return assemble(migrated)
}

/**
 * Retired: silent BYOK → official migration is removed.
 * PreferOfficialCloud is routing preference only; BYOK stays user-visible.
 * Marks the legacy key so older builds that still migrate treat this device as done.
 */
export function migrateByokToOfficialOnce(settings: ApiSettings): ApiSettings {
  try {
    if (hostStorageGet(BYOK_TO_OFFICIAL_MIGRATION_KEY) !== '1') {
      hostStorageSet(BYOK_TO_OFFICIAL_MIGRATION_KEY, '1')
    }
  } catch {
    /* ignore */
  }
  return settings
}

export function loadSettings(): ApiSettings {
  const raw = hostSecretGet(STORAGE_KEY)
  try {
    if (!raw) {
      return adoptOwnAiIfOfficialUnavailable(
        migrateByokToOfficialOnce(seedFromEnvOnce()),
      )
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const migrated = migrateLegacyApiSettings(parsed, isCloudBuildForAi())
    const settings = assemble({
      ...migrated,
      configSets:
        parsed.configSets && typeof parsed.configSets === 'object'
          ? (parsed.configSets as ApiSettings['configSets'])
          : undefined,
      officialCatalog:
        parsed.officialCatalog && typeof parsed.officialCatalog === 'object'
          ? (parsed.officialCatalog as ApiSettings['officialCatalog'])
          : undefined,
      aiTransport:
        parsed.aiTransport === 'off' ||
        parsed.aiTransport === 'ondevice' ||
        parsed.aiTransport === 'byok' ||
        parsed.aiTransport === 'pocket_proxy'
          ? parsed.aiTransport
          : undefined,
      aiTransportBeforeOnDevice:
        parsed.aiTransportBeforeOnDevice === 'byok' ||
        parsed.aiTransportBeforeOnDevice === 'pocket_proxy'
          ? parsed.aiTransportBeforeOnDevice
          : undefined,
    })
    hydrateOfficialCatalogCache(settings.officialCatalog)
    // Persist upgraded shape once (providers migrate or configSets backfill)
    if (!Array.isArray(parsed.providers) || !parsed.configSets) {
      hostSecretSet(STORAGE_KEY, JSON.stringify(settings))
    }
    return adoptOwnAiIfOfficialUnavailable(migrateByokToOfficialOnce(settings))
  } catch {
    return adoptOwnAiIfOfficialUnavailable(
      migrateByokToOfficialOnce(defaultSettings()),
    )
  }
}

function seedFromEnvOnce(): ApiSettings {
  if (hostStorageGet(SEEDED_FROM_ENV_KEY) === '1') {
    return defaultSettings()
  }
  const env = fromEnv()
  const migrated = migrateLegacyApiSettings(
    {
      baseUrl: env.baseUrl || defaultByokPreset.baseUrl,
      apiKey: env.apiKey || '',
      model: env.model || DEFAULT_EFFORT_MODEL,
      aiTransport: 'byok',
      models: [...DEFAULT_MODELS],
      effortModels: { ...DEFAULT_EFFORT_MODELS },
      modelRatesCny: { ...DEFAULT_MODEL_RATES_CNY },
      trackCostCny: true,
    },
    isCloudBuildForAi(),
  )
  const seeded = assemble(migrated)
  hostStorageSet(SEEDED_FROM_ENV_KEY, '1')
  if (env.apiKey || env.baseUrl || env.model) {
    hostSecretSet(STORAGE_KEY, JSON.stringify(seeded))
  }
  return seeded
}

export function saveSettings(settings: ApiSettings): void {
  const raw = settings as unknown as Record<string, unknown>
  const migrated =
    Array.isArray(settings.providers) && settings.providers.length > 0
      ? {
          providers: settings.providers,
          effortBindings: settings.effortBindings,
          configSets: settings.configSets,
          officialCatalog: settings.officialCatalog,
          aiTransport: settings.aiTransport,
          aiTransportBeforeOnDevice: settings.aiTransportBeforeOnDevice,
        }
      : {
          ...migrateLegacyApiSettings(raw, isCloudBuildForAi()),
          configSets: settings.configSets,
          officialCatalog: settings.officialCatalog,
          aiTransport: settings.aiTransport,
          aiTransportBeforeOnDevice: settings.aiTransportBeforeOnDevice,
        }
  const next = adoptOwnAiIfOfficialUnavailable(assemble(migrated))
  // Validate HTTP BYOK providers that are bound by any tier
  for (const binding of Object.values(next.effortBindings)) {
    const provider = next.providers.find((p) => p.id === binding.providerId)
    if (!provider) {
      throw new Error(t('errors.settings.modelRequired'))
    }
    if (isByokHttpProviderKind(provider.kind)) {
      if (!provider.baseUrl?.trim()) {
        throw new Error(t('errors.settings.baseUrlRequired'))
      }
    }
    if (!binding.modelId.trim()) {
      throw new Error(t('errors.settings.modelRequired'))
    }
  }
  hostSecretSet(STORAGE_KEY, JSON.stringify(next))
  hostStorageSet(SEEDED_FROM_ENV_KEY, '1')
}

export function hasApiKey(settings: ApiSettings = loadSettings()): boolean {
  try {
    const { provider, binding } = resolveEffortBinding(settings, 'standard')
    if (provider.kind === 'pocket_official') {
      return explicitDialogueProvider(settings) === provider.id
        ? isOfficialAiProviderAvailable() : prefersOfficialCloud()
    }
    if (provider.kind === 'ondevice') {
      return loadOnDeviceLlmPrefs().installedModelIds.includes(binding.modelId)
    }
    return Boolean(provider.apiKey?.trim())
  } catch {
    return Boolean(settings.apiKey?.trim())
  }
}

export function clearSettings(): void {
  hostSecretRemove(STORAGE_KEY)
  hostStorageSet(SEEDED_FROM_ENV_KEY, '1')
}

export function normalizeModelRatesCny(
  raw: unknown,
): Record<string, ModelRateCny> {
  if (!raw || typeof raw !== 'object') {
    return mergeModelRatesCny(null)
  }
  const stored: Record<string, ModelRateCny> = {}
  for (const [id, rate] of Object.entries(raw as Record<string, unknown>)) {
    if (isValidModelRateCny(rate)) stored[id] = rate
  }
  return mergeModelRatesCny(stored)
}

export function markOnboardingDone(): void {
  hostStorageSet('sepzok.onboarding.done', '1')
}

export function isOnboardingDone(): boolean {
  return hostStorageGet('sepzok.onboarding.done') === '1'
}

export function clearOnboardingDone(): void {
  hostStorageRemove('sepzok.onboarding.done')
}

const ACTIVE_HOME_KEY = 'sepzok.activeHomeAppId'
const LAST_APP_KEY = 'sepzok.lastAppId'
const DEFAULT_HOME_PRESET = 'home-v1'

export function getActiveHomeAppId(): string | null {
  const raw = hostStorageGet(ACTIVE_HOME_KEY)
  return raw ? rewriteOfficialAppId(raw) : null
}

export function setActiveHomeAppId(id: string): void {
  hostStorageSet(ACTIVE_HOME_KEY, rewriteOfficialAppId(id))
}

export function clearActiveHomeAppId(): void {
  hostStorageRemove(ACTIVE_HOME_KEY)
}

export function getLastAppId(): string | null {
  return hostStorageGet(LAST_APP_KEY)
}

export function setLastAppId(id: string): void {
  hostStorageSet(LAST_APP_KEY, id)
}

export function getDefaultHomePresetId(): string {
  return DEFAULT_HOME_PRESET
}
