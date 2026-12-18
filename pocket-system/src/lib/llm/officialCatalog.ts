/**
 * Server-issued Sepzok Official LLM catalog (no apiKey / upstream baseUrl).
 */
import { isByokHttpProviderKind } from './protocolWireRegistry.ts'
import type {
  AiModelConfig,
  AiProviderConfig,
  ApiSettings,
  EffortBinding,
  EffortModelTier,
} from '../../types'
import {
  DEFAULT_OFFICIAL_AI_MODEL,
  OFFICIAL_AI_MODELS,
} from '../cloud/officialAiModels.ts'
import { isOfficialAiProviderAvailable } from '../cloud/serviceProfile.ts'
import {
  defaultOfficialModelCategories,
  modelMatchesCapability,
  normalizeModelCategories,
} from './modelCategories.ts'
import {
  createOfficialProvider,
  DEFAULT_BYOK_PROVIDER_ID,
  findModel,
  findProvider,
  OFFICIAL_PROVIDER_DISPLAY_NAME,
  ONDEVICE_PROVIDER_ID,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from './aiProviders.ts'
import { explicitDialogueProvider } from './dialogueChoice.ts'
import { seedVisualBindingsFromProviders } from './configSets.ts'

export type OfficialCatalogTierBinding = {
  modelId: string
  label: string
  providerId: string
  providerName: string
} | null

export type OfficialCatalogModelPoolEntry = {
  providerId: string
  providerName: string
  modelId: string
  label: string
  categories: string[]
}

export type OfficialCatalogSelectableSet = {
  id: string
  name: string
  isDefault: boolean
}

export type OfficialLlmCatalog = {
  configSetId: string | null
  configSetName: string | null
  inheritDefault: boolean
  opsPinned?: boolean
  customizeEnabled?: boolean
  canCustomize?: boolean
  canSelectConfigSet?: boolean
  preferredConfigSetId?: string | null
  selectableConfigSets?: OfficialCatalogSelectableSet[]
  modelPool?: OfficialCatalogModelPoolEntry[]
  capabilities: {
    text?: Partial<Record<EffortModelTier, OfficialCatalogTierBinding>>
    chat?: Partial<Record<EffortModelTier, OfficialCatalogTierBinding>>
    visual_understanding?: Partial<
      Record<EffortModelTier, OfficialCatalogTierBinding>
    >
    image_generation?: Partial<
      Record<'economy' | 'standard' | 'premium', OfficialCatalogTierBinding>
    >
    video_generation?: Partial<
      Record<'economy' | 'standard' | 'premium', OfficialCatalogTierBinding>
    >
    mesh_3d?: Partial<
      Record<'economy' | 'standard' | 'premium', OfficialCatalogTierBinding>
    >
    speech_synthesis?: Partial<
      Record<'economy' | 'standard' | 'premium', OfficialCatalogTierBinding>
    >
  }
  baseCapabilities?: OfficialLlmCatalog['capabilities']
  llmModel?: string | null
  llmAllowedModels?: string[]
  error?: { code?: string; message?: string }
}

const TEXT_TIERS: EffortModelTier[] = [
  'turbo',
  'standard',
  'siege',
  'uncapped',
]

const MEDIA_CAPS = [
  'image_generation',
  'video_generation',
  'mesh_3d',
  'speech_synthesis',
] as const

let cachedCatalog: OfficialLlmCatalog | null = null

export function getCachedOfficialCatalog(): OfficialLlmCatalog | null {
  return cachedCatalog
}

export function setCachedOfficialCatalog(
  catalog: OfficialLlmCatalog | null,
): void {
  cachedCatalog = catalog
}

function parseTierBinding(raw: unknown): OfficialCatalogTierBinding {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const modelId = typeof o.modelId === 'string' ? o.modelId : ''
  if (!modelId) return null
  return {
    modelId,
    label: typeof o.label === 'string' ? o.label : modelId,
    providerId: typeof o.providerId === 'string' ? o.providerId : '',
    providerName: typeof o.providerName === 'string' ? o.providerName : '',
  }
}

function parseCapabilities(
  raw: unknown,
): OfficialLlmCatalog['capabilities'] {
  if (!raw || typeof raw !== 'object') return {}
  return raw as OfficialLlmCatalog['capabilities']
}

export function parseOfficialLlmCatalog(raw: unknown): OfficialLlmCatalog | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const capabilities = parseCapabilities(o.capabilities)
  const selectableConfigSets = Array.isArray(o.selectableConfigSets)
    ? o.selectableConfigSets
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => ({
          id: String(x.id || ''),
          name: String(x.name || x.id || ''),
          isDefault: x.isDefault === true,
        }))
        .filter((x) => x.id)
    : []
  const modelPool = Array.isArray(o.modelPool)
    ? o.modelPool
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => ({
          providerId: String(x.providerId || ''),
          providerName: String(x.providerName || x.providerId || ''),
          modelId: String(x.modelId || ''),
          label: String(x.label || x.modelId || ''),
          categories: normalizeModelCategories(x.categories),
        }))
        .filter((x) => x.providerId && x.modelId)
    : []
  return {
    configSetId:
      typeof o.configSetId === 'string' ? o.configSetId : null,
    configSetName:
      typeof o.configSetName === 'string' ? o.configSetName : null,
    inheritDefault: o.inheritDefault !== false,
    opsPinned: o.opsPinned === true,
    customizeEnabled: o.customizeEnabled === true,
    canCustomize: o.canCustomize === true || modelPool.length > 0,
    canSelectConfigSet:
      o.canSelectConfigSet === true ||
      (o.opsPinned !== true && selectableConfigSets.length > 0),
    preferredConfigSetId:
      typeof o.preferredConfigSetId === 'string'
        ? o.preferredConfigSetId
        : null,
    selectableConfigSets,
    modelPool,
    capabilities,
    baseCapabilities: o.baseCapabilities
      ? parseCapabilities(o.baseCapabilities)
      : undefined,
    llmModel: typeof o.llmModel === 'string' ? o.llmModel : null,
    llmAllowedModels: Array.isArray(o.llmAllowedModels)
      ? o.llmAllowedModels.filter((x): x is string => typeof x === 'string')
      : undefined,
    error:
      o.error && typeof o.error === 'object'
        ? (o.error as { code?: string; message?: string })
        : undefined,
  }
}

function modelsFromCatalog(catalog: OfficialLlmCatalog): AiModelConfig[] {
  const categories = defaultOfficialModelCategories()
  const seen = new Set<string>()
  const models: AiModelConfig[] = []
  const push = (
    id: string,
    label?: string,
    cats?: string[],
  ) => {
    if (!id || seen.has(id)) return
    seen.add(id)
    models.push({
      id,
      label: label || id,
      billingEnabled: true,
      billingMethod: 'cloud_quota',
      categories: cats?.length
        ? (normalizeModelCategories(cats) as AiModelConfig['categories'])
        : [...categories],
    })
  }
  for (const tier of TEXT_TIERS) {
    const b = catalog.capabilities.text?.[tier]
    if (b?.modelId) push(b.modelId, b.label)
  }
  for (const tier of TEXT_TIERS) {
    const b = catalog.capabilities.chat?.[tier]
    if (b?.modelId) push(b.modelId, b.label)
  }
  for (const tier of TEXT_TIERS) {
    const b = catalog.capabilities.visual_understanding?.[tier]
    if (b?.modelId) push(b.modelId, b.label)
  }
  for (const entry of catalog.modelPool || []) {
    push(entry.modelId, entry.label, entry.categories)
  }
  if (models.length === 0) {
    const ids =
      catalog.llmAllowedModels?.length
        ? catalog.llmAllowedModels
        : [...OFFICIAL_AI_MODELS]
    for (const id of ids) push(id)
  }
  if (models.length === 0) {
    push(DEFAULT_OFFICIAL_AI_MODEL)
  }
  return models
}

/**
 * Project server catalog onto pocket_official provider + official effort
 * bindings. BYOK bindings are preserved. Never writes apiKey/baseUrl for official.
 */
export function applyOfficialCatalogToSettings(
  settings: ApiSettings,
  catalog: OfficialLlmCatalog | null | undefined,
): ApiSettings {
  if (!catalog || catalog.error) {
    return settings
  }
  setCachedOfficialCatalog(catalog)

  const models = modelsFromCatalog(catalog)
  let providers = settings.providers.map((p) =>
    p.id === POCKET_OFFICIAL_PROVIDER_ID
      ? {
          ...p,
          name: OFFICIAL_PROVIDER_DISPLAY_NAME,
          models,
          kind: 'pocket_official' as const,
        }
      : p,
  )
  if (!providers.some((p) => p.id === POCKET_OFFICIAL_PROVIDER_ID)) {
    providers = [
      { ...createOfficialProvider(models.map((m) => m.id)), models },
      ...providers,
    ]
  }

  const effortBindings = { ...settings.effortBindings }
  for (const tier of TEXT_TIERS) {
    const b = catalog.capabilities.text?.[tier]
    if (!b?.modelId) continue
    const cur = effortBindings[tier]
    if (!cur || cur.providerId === POCKET_OFFICIAL_PROVIDER_ID) {
      effortBindings[tier] = {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: b.modelId,
      } satisfies EffortBinding
    }
  }

  // Refresh official-bound tiers inside local default config set
  const configSets = { ...(settings.configSets || {}) }
  const defaultEntry = Object.entries(configSets).find(([, s]) => s.isDefault)
  if (defaultEntry) {
    const [setId, set] = defaultEntry
    const text = { ...(set.bindings?.text || {}) }
    for (const tier of TEXT_TIERS) {
      const b = catalog.capabilities.text?.[tier]
      if (!b?.modelId) continue
      const cur = text[tier]
      if (!cur || cur.providerId === POCKET_OFFICIAL_PROVIDER_ID) {
        text[tier] = {
          providerId: POCKET_OFFICIAL_PROVIDER_ID,
          modelId: b.modelId,
        }
      }
    }
    const visual = { ...(set.bindings?.visual_understanding || {}) }
    const visCaps = catalog.capabilities.visual_understanding
    if (visCaps) {
      for (const tier of TEXT_TIERS) {
        const b = visCaps[tier]
        if (!b?.modelId) continue
        const cur = visual[tier]
        if (!cur || cur.providerId === POCKET_OFFICIAL_PROVIDER_ID) {
          visual[tier] = {
            providerId: POCKET_OFFICIAL_PROVIDER_ID,
            modelId: b.modelId,
          }
        }
      }
    } else {
      for (const tier of TEXT_TIERS) {
        const cur = visual[tier]
        if (cur?.providerId && cur?.modelId) continue
        const textRef = text[tier]
        if (
          !textRef?.modelId ||
          textRef.providerId !== POCKET_OFFICIAL_PROVIDER_ID
        ) {
          continue
        }
        const model = models.find((m) => m.id === textRef.modelId)
        if (
          !model ||
          !normalizeModelCategories(model.categories).includes(
            'visual_understanding',
          )
        ) {
          continue
        }
        visual[tier] = {
          providerId: POCKET_OFFICIAL_PROVIDER_ID,
          modelId: textRef.modelId,
        }
      }
    }
    configSets[setId] = {
      ...set,
      bindings: {
        ...set.bindings,
        text,
        visual_understanding: visual,
      },
    }
  }

  const legacy = projectLegacyFields({ providers, effortBindings })
  const withProviders: ApiSettings = {
    ...settings,
    providers,
    effortBindings,
    configSets: Object.keys(configSets).length
      ? configSets
      : settings.configSets,
    officialCatalog: catalog,
    ...legacy,
  }
  return {
    ...withProviders,
    configSets: seedVisualBindingsFromProviders(
      withProviders,
      withProviders.configSets || {},
    ),
  }
}

export type AdoptOfficialAiOpts = {
  /** When true, leave all BYOK bindings alone (user opened 自备密钥). */
  byokUiEnabled?: boolean
  /** One-time migration: move every BYOK binding to official, even with a key. */
  force?: boolean
}

function officialModelIdForTier(
  official: NonNullable<ReturnType<typeof findProvider>>,
  catalog: OfficialLlmCatalog | null | undefined,
  tier: EffortModelTier,
): string {
  const fromCatalog = catalog?.capabilities.text?.[tier]?.modelId
  if (fromCatalog && findModel(official, fromCatalog)) return fromCatalog
  return official.models[0]?.id || DEFAULT_OFFICIAL_AI_MODEL
}

function byokProviderHasKey(
  settings: ApiSettings,
  providerId: string,
): boolean {
  const provider = findProvider(settings.providers, providerId)
  return Boolean(
    provider && isByokHttpProviderKind(provider.kind) && provider.apiKey?.trim(),
  )
}

function keepByokBinding(
  settings: ApiSettings,
  providerId: string | undefined,
  opts?: AdoptOfficialAiOpts,
): boolean {
  if (opts?.force) return false
  if (!providerId || providerId === POCKET_OFFICIAL_PROVIDER_ID) return false
  return byokProviderHasKey(settings, providerId)
}

function officialVisualModelIdForTier(
  official: NonNullable<ReturnType<typeof findProvider>>,
  catalog: OfficialLlmCatalog | null | undefined,
  tier: EffortModelTier,
): string | null {
  const fromCatalog = catalog?.capabilities.visual_understanding?.[tier]?.modelId
  if (fromCatalog && findModel(official, fromCatalog)) return fromCatalog
  const vision = official.models.filter((m) =>
    normalizeModelCategories(m.categories).includes('visual_understanding'),
  )
  if (!vision.length) return null
  const textId = officialModelIdForTier(official, catalog, tier)
  return vision.find((m) => m.id === textId)?.id || vision[0]!.id
}

/**
 * After login, empty BYOK defaults should use official AI.
 * `force` migrates every BYOK binding (including keyed ones) to official.
 */
export function adoptOfficialAiIfNeeded(
  settings: ApiSettings,
  opts?: AdoptOfficialAiOpts,
): ApiSettings {
  if (!opts?.force && opts?.byokUiEnabled) return settings
  const official = findProvider(settings.providers, POCKET_OFFICIAL_PROVIDER_ID)
  if (!official) return settings

  const catalog = cachedCatalog
  const effortBindings = { ...settings.effortBindings }
  let changed = false
  for (const tier of TEXT_TIERS) {
    const cur = effortBindings[tier]
    if (cur?.providerId === POCKET_OFFICIAL_PROVIDER_ID) continue
    if (cur?.providerId === ONDEVICE_PROVIDER_ID) continue
    if (keepByokBinding(settings, cur?.providerId, opts)) continue
    effortBindings[tier] = {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: officialModelIdForTier(official, catalog, tier),
    }
    changed = true
  }

  const configSets = { ...(settings.configSets || {}) }
  const entries = opts?.force
    ? Object.entries(configSets)
    : Object.entries(configSets).filter(([, s]) => s.isDefault)
  for (const [setId, set] of entries) {
    const text = { ...(set.bindings?.text || {}) }
    const visual = { ...(set.bindings?.visual_understanding || {}) }
    let setChanged = false
    for (const tier of TEXT_TIERS) {
      const cur = text[tier]
      if (cur?.providerId === POCKET_OFFICIAL_PROVIDER_ID) continue
      if (cur?.providerId === ONDEVICE_PROVIDER_ID) continue
      if (keepByokBinding(settings, cur?.providerId, opts)) continue
      text[tier] = {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId: officialModelIdForTier(official, catalog, tier),
      }
      setChanged = true
    }
    for (const tier of TEXT_TIERS) {
      const cur = visual[tier]
      if (
        !cur?.providerId ||
        cur.providerId === POCKET_OFFICIAL_PROVIDER_ID ||
        cur.providerId === ONDEVICE_PROVIDER_ID
      ) {
        continue
      }
      if (keepByokBinding(settings, cur.providerId, opts)) continue
      const modelId = officialVisualModelIdForTier(official, catalog, tier)
      if (!modelId) continue
      visual[tier] = {
        providerId: POCKET_OFFICIAL_PROVIDER_ID,
        modelId,
      }
      setChanged = true
    }
    if (setChanged) {
      configSets[setId] = {
        ...set,
        bindings: {
          ...set.bindings,
          text,
          visual_understanding: visual,
        },
      }
      changed = true
    }
  }

  if (!changed) return settings
  const legacy = projectLegacyFields({
    providers: settings.providers,
    effortBindings,
  })
  const next: ApiSettings = {
    ...settings,
    effortBindings,
    configSets: Object.keys(configSets).length
      ? configSets
      : settings.configSets,
    ...legacy,
  }
  return {
    ...next,
    configSets: seedVisualBindingsFromProviders(
      next,
      next.configSets || {},
    ),
  }
}

export type AdoptOwnAiOpts = {
  officialAvailable?: boolean
}

function keyedOwnAiProvider(settings: ApiSettings) {
  const keyed = settings.providers.filter(
    (p) =>
      isByokHttpProviderKind(p.kind) &&
      Boolean(p.apiKey?.trim()),
  )
  return (
    keyed.find((p) => p.id === DEFAULT_BYOK_PROVIDER_ID) || keyed[0] || null
  )
}

function ownAiTextModelId(provider: AiProviderConfig): string {
  const language = provider.models.find((m) =>
    modelMatchesCapability(normalizeModelCategories(m.categories), 'text'),
  )
  return language?.id || provider.models[0]?.id || ''
}

function ownAiVisualModelId(provider: AiProviderConfig): string | null {
  return (
    provider.models.find((m) =>
      modelMatchesCapability(
        normalizeModelCategories(m.categories),
        'visual_understanding',
      ),
    )?.id || null
  )
}

/**
 * Official AI needs a session. Leftover official bindings with a saved own
 * key would still throw login errors — move text (and vision if the key's
 * provider can see images) onto that provider. On-device rows stay.
 */
export function adoptOwnAiIfOfficialUnavailable(
  settings: ApiSettings,
  opts?: AdoptOwnAiOpts,
): ApiSettings {
  const officialAvailable =
    opts?.officialAvailable ?? isOfficialAiProviderAvailable()
  if (officialAvailable) return settings
  // Signing out must not silently move a confirmed paid choice to a saved key.
  if (explicitDialogueProvider(settings) === POCKET_OFFICIAL_PROVIDER_ID) return settings
  const own = keyedOwnAiProvider(settings)
  if (!own) return settings
  const textModelId = ownAiTextModelId(own)
  if (!textModelId) return settings
  const visualModelId = ownAiVisualModelId(own)

  const effortBindings = { ...settings.effortBindings }
  let changed = false
  for (const tier of TEXT_TIERS) {
    const cur = effortBindings[tier]
    if (cur?.providerId !== POCKET_OFFICIAL_PROVIDER_ID) continue
    effortBindings[tier] = { providerId: own.id, modelId: textModelId }
    changed = true
  }

  const configSets = { ...(settings.configSets || {}) }
  for (const [setId, set] of Object.entries(configSets).filter(
    ([, row]) => row.isDefault,
  )) {
    const text = { ...(set.bindings?.text || {}) }
    const visual = { ...(set.bindings?.visual_understanding || {}) }
    let setChanged = false
    for (const tier of TEXT_TIERS) {
      if (text[tier]?.providerId !== POCKET_OFFICIAL_PROVIDER_ID) continue
      text[tier] = { providerId: own.id, modelId: textModelId }
      setChanged = true
    }
    if (visualModelId) {
      for (const tier of TEXT_TIERS) {
        if (visual[tier]?.providerId !== POCKET_OFFICIAL_PROVIDER_ID) continue
        visual[tier] = { providerId: own.id, modelId: visualModelId }
        setChanged = true
      }
    }
    if (!setChanged) continue
    configSets[setId] = {
      ...set,
      bindings: {
        ...set.bindings,
        text,
        visual_understanding: visual,
      },
    }
    changed = true
  }

  if (!changed) return settings
  const legacy = projectLegacyFields({
    providers: settings.providers,
    effortBindings,
  })
  const next: ApiSettings = {
    ...settings,
    effortBindings,
    configSets: Object.keys(configSets).length
      ? configSets
      : settings.configSets,
    ...legacy,
  }
  return {
    ...next,
    configSets: seedVisualBindingsFromProviders(
      next,
      next.configSets || {},
    ),
  }
}

export function mediaTierRows(catalog: OfficialLlmCatalog | null | undefined) {
  if (!catalog) return []
  return MEDIA_CAPS.map((capability) => {
    const tiers = (['economy', 'standard', 'premium'] as const).map((tier) => ({
      tier,
      binding: parseTierBinding(
        (catalog.capabilities[capability] as Record<string, unknown> | undefined)?.[
          tier
        ],
      ),
    }))
    return { capability, tiers }
  })
}
