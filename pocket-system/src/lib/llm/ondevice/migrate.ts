import { loadSettings, saveSettings } from '../../settings.ts'
import { ONDEVICE_PROVIDER_ID, projectLegacyFields } from '../aiProviders.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
  isOnDeviceModelId,
  type OnDeviceModelId,
} from './ids.ts'
import { canUseOnDeviceLlm, callLlmRpc } from './infer.ts'
import { ONDEVICE_IMPORTED_MODEL_ID, type OnDeviceLlmPrefs } from './prefs.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../../hostStorage.ts'
import { ONDEVICE_CATALOG_MIGRATION_KEYS } from '../ondeviceModelIds.generated.ts'

function catalogMigrationKey(): string {
  const key = ONDEVICE_CATALOG_MIGRATION_KEYS[0]
  if (ONDEVICE_CATALOG_MIGRATION_KEYS.length !== 1 || !key) {
    throw new Error('on-device catalog migration key is not declared once')
  }
  return key
}

export const ONDEVICE_CATALOG_MIGRATION_KEY = catalogMigrationKey()
export const ONDEVICE_SUGGESTED_MODEL_KEY = 'sepzok.llm.ondevice.suggested.v1'

/** Removed from catalog in Qwen 3.5 refresh — purge on disk + remap prefs/bindings. */
export const LEGACY_ONDEVICE_CATALOG_IDS = [
  'qwen25-05b',
  'qwen25-15b',
  'qwen3-06b',
  'qwen3-17b',
  'qwen3-vl-2b',
  'qwen25-vl-3b',
] as const

export type LegacyOnDeviceCatalogId = (typeof LEGACY_ONDEVICE_CATALOG_IDS)[number]

export type OnDeviceCatalogMigrationResult = {
  ran: boolean
  removedLegacyIds: string[]
  suggestedModelId: OnDeviceModelId | ''
  reboundStandard: boolean
}

export function isLegacyOnDeviceCatalogId(id: string): boolean {
  return (LEGACY_ONDEVICE_CATALOG_IDS as readonly string[]).includes(id)
}

/** Map retired catalog ids to closest Qwen 3.5 pack for download hints / binding rebound. */
export function mapLegacyOnDeviceCatalogId(id: string): OnDeviceModelId | undefined {
  switch (id) {
    case 'qwen25-05b':
    case 'qwen3-06b':
      return ONDEVICE_MODEL_QWEN35_08B_ID
    case 'qwen25-15b':
    case 'qwen3-17b':
    case 'qwen3-vl-2b':
    case 'qwen25-vl-3b':
      return ONDEVICE_MODEL_QWEN35_2B_ID
    default:
      return undefined
  }
}

export function getSuggestedOnDeviceModelId(): OnDeviceModelId | '' {
  if (typeof localStorage === 'undefined') return ''
  const raw = hostStorageGet(ONDEVICE_SUGGESTED_MODEL_KEY)?.trim() || ''
  return isOnDeviceModelId(raw) ? raw : ''
}

export function clearSuggestedOnDeviceModelId(): void {
  if (typeof localStorage === 'undefined') return
  hostStorageRemove(ONDEVICE_SUGGESTED_MODEL_KEY)
}

function readRawPrefs(): Partial<OnDeviceLlmPrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet('sepzok.llm.ondevice.v1')
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceLlmPrefs>
  } catch {
    return {}
  }
}

function pickSuggestedModelId(raw: Partial<OnDeviceLlmPrefs>): OnDeviceModelId {
  const installed = Array.isArray(raw.installedModelIds) ? raw.installedModelIds : []
  const candidates = [
    typeof raw.activeModelId === 'string' ? raw.activeModelId : '',
    ...installed,
  ]
  for (const id of candidates) {
    const mapped = mapLegacyOnDeviceCatalogId(id)
    if (mapped === ONDEVICE_MODEL_QWEN35_2B_ID) return ONDEVICE_MODEL_QWEN35_2B_ID
  }
  for (const id of candidates) {
    const mapped = mapLegacyOnDeviceCatalogId(id)
    if (mapped) return mapped
  }
  return ONDEVICE_MODEL_QWEN35_08B_ID
}

function purgeLegacyOnDeviceNative(): string[] {
  if (!canUseOnDeviceLlm()) return []
  const env = callLlmRpc('migrateCatalog')
  if (!env.ok) return []
  const removed = env.body.removed
  if (!Array.isArray(removed)) return []
  return removed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
}

function migrateSettingsBindings(
  legacyIds: readonly string[],
  suggestedId: OnDeviceModelId,
): boolean {
  const settings = loadSettings()
  let changed = false
  const nextBindings = { ...settings.effortBindings }

  for (const [effort, binding] of Object.entries(nextBindings)) {
    if (
      binding?.providerId === ONDEVICE_PROVIDER_ID &&
      legacyIds.includes(binding.modelId)
    ) {
      nextBindings[effort as keyof typeof nextBindings] = {
        providerId: ONDEVICE_PROVIDER_ID,
        modelId: suggestedId,
      }
      changed = true
    }
  }

  let nextModel = settings.model
  if (legacyIds.includes(settings.model)) {
    nextModel = suggestedId
    changed = true
  }

  if (!changed) return false

  const legacy = projectLegacyFields({
    providers: settings.providers,
    effortBindings: nextBindings,
  })
  saveSettings({
    ...settings,
    effortBindings: nextBindings,
    model: nextModel,
    ...legacy,
  })
  return true
}

/** One-time Qwen 2.5 / Qwen3 → Qwen 3.5 catalog migration (web prefs + settings + native purge). */
export function migrateOnDeviceLlmCatalogIfNeeded(): OnDeviceCatalogMigrationResult {
  if (typeof localStorage === 'undefined') {
    return {
      ran: false,
      removedLegacyIds: [],
      suggestedModelId: '',
      reboundStandard: false,
    }
  }
  if (hostStorageGet(ONDEVICE_CATALOG_MIGRATION_KEY) === '1') {
    return {
      ran: false,
      removedLegacyIds: [],
      suggestedModelId: getSuggestedOnDeviceModelId(),
      reboundStandard: false,
    }
  }

  const raw = readRawPrefs()
  const installed = Array.isArray(raw.installedModelIds)
    ? raw.installedModelIds.filter((id): id is string => typeof id === 'string')
    : []
  const legacyInPrefs = [
    ...new Set(
      [
        ...installed.filter(isLegacyOnDeviceCatalogId),
        typeof raw.activeModelId === 'string' && isLegacyOnDeviceCatalogId(raw.activeModelId)
          ? raw.activeModelId
          : '',
      ].filter(Boolean),
    ),
  ]

  const hadLegacyBinding = (() => {
    const settings = loadSettings()
    if (isLegacyOnDeviceCatalogId(settings.model)) return true
    return Object.values(settings.effortBindings || {}).some(
      (b) =>
        b?.providerId === ONDEVICE_PROVIDER_ID &&
        isLegacyOnDeviceCatalogId(b.modelId),
    )
  })()

  const shouldRun =
    legacyInPrefs.length > 0 ||
    hadLegacyBinding ||
    (typeof raw.activeModelId === 'string' &&
      isLegacyOnDeviceCatalogId(raw.activeModelId))

  if (!shouldRun) {
    hostStorageSet(ONDEVICE_CATALOG_MIGRATION_KEY, '1')
    return {
      ran: false,
      removedLegacyIds: [],
      suggestedModelId: '',
      reboundStandard: false,
    }
  }

  const suggestedModelId = pickSuggestedModelId(raw)
  const removedLegacyIds = purgeLegacyOnDeviceNative()
  const reboundStandard = migrateSettingsBindings(
    LEGACY_ONDEVICE_CATALOG_IDS,
    suggestedModelId,
  )

  const nextInstalled = installed.filter(
    (id) =>
      !isLegacyOnDeviceCatalogId(id) &&
      (isOnDeviceModelId(id) || id === ONDEVICE_IMPORTED_MODEL_ID),
  )
  let nextActive = typeof raw.activeModelId === 'string' ? raw.activeModelId.trim() : ''
  if (!nextActive || isLegacyOnDeviceCatalogId(nextActive)) {
    nextActive = nextInstalled.includes(suggestedModelId)
      ? suggestedModelId
      : suggestedModelId
  }
  if (
    nextActive &&
    !isOnDeviceModelId(nextActive) &&
    nextActive !== ONDEVICE_IMPORTED_MODEL_ID
  ) {
    nextActive = suggestedModelId
  }

  hostStorageSet(
    'sepzok.llm.ondevice.v1',
    JSON.stringify({
      installedModelIds: nextInstalled,
      activeModelId: nextActive,
    }),
  )
  hostStorageSet(ONDEVICE_SUGGESTED_MODEL_KEY, suggestedModelId)
  hostStorageSet(ONDEVICE_CATALOG_MIGRATION_KEY, '1')

  return {
    ran: true,
    removedLegacyIds: [
      ...new Set([...legacyInPrefs, ...removedLegacyIds]),
    ],
    suggestedModelId,
    reboundStandard,
  }
}
