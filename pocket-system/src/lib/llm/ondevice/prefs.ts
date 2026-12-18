import { isOnDeviceModelId } from './ids.ts'
import {
  capabilityTierForModelId,
  isOnDeviceCapabilityTier,
  installedModelIdForCapabilityTier,
  type OnDeviceCapabilityTier,
} from './tiers.ts'
import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'
import {
  clearSuggestedOnDeviceModelId,
  getSuggestedOnDeviceModelId,
  isLegacyOnDeviceCatalogId,
  migrateOnDeviceLlmCatalogIfNeeded,
} from './migrate.ts'

const STORAGE_KEY = 'sepzok.llm.ondevice.v1'
export const ONDEVICE_LLM_CHANGE_EVENT = 'sepzok-llm-ondevice-changed'
export const ONDEVICE_IMPORTED_MODEL_ID = 'imported'

function isStoredOnDeviceModelId(id: string): boolean {
  return isOnDeviceModelId(id) || id === ONDEVICE_IMPORTED_MODEL_ID
}

export type OnDeviceLlmPrefs = {
  installedModelIds: string[]
  activeModelId: string
  /**
   * Explicit on-device short reply pick (settings Load / answer-capability).
   * Pins chat to local the same way speech `pinLocal*` does.
   * Independent of Studio text/LLM slot.
   */
  lightAppUsesOnDevice: boolean
  /** Settings answer-capability pick. Does not unload a loaded model. */
  preferredCapabilityTier?: OnDeviceCapabilityTier
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_LLM_CHANGE_EVENT))
}

function readRaw(): Partial<OnDeviceLlmPrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceLlmPrefs>
  } catch {
    return {}
  }
}

export function normalizeOnDeviceLlmPrefs(
  raw: Partial<OnDeviceLlmPrefs> = {},
): OnDeviceLlmPrefs {
  const installed = Array.isArray(raw.installedModelIds)
    ? raw.installedModelIds.filter(
        (id): id is string =>
          typeof id === 'string' &&
          !isLegacyOnDeviceCatalogId(id) &&
          isStoredOnDeviceModelId(id),
      )
    : []
  const unique = [...new Set(installed)]
  const activeRaw =
    typeof raw.activeModelId === 'string' ? raw.activeModelId.trim() : ''
  let active = ''
  if (activeRaw && !isLegacyOnDeviceCatalogId(activeRaw) && unique.includes(activeRaw)) {
    active = activeRaw
  } else if (activeRaw && isOnDeviceModelId(activeRaw)) {
    active = activeRaw
  } else {
    const suggested = getSuggestedOnDeviceModelId()
    if (suggested) active = suggested
    else active = unique[0] || ''
  }
  const preferredRaw =
    typeof raw.preferredCapabilityTier === 'string'
      ? raw.preferredCapabilityTier.trim()
      : ''
  const preferredCapabilityTier: OnDeviceCapabilityTier = isOnDeviceCapabilityTier(
    preferredRaw,
  )
    ? preferredRaw
    : capabilityTierForModelId(active) || 'standard'
  return {
    installedModelIds: unique,
    activeModelId: active,
    lightAppUsesOnDevice: raw.lightAppUsesOnDevice === true,
    preferredCapabilityTier,
  }
}

export function loadOnDeviceLlmPrefs(): OnDeviceLlmPrefs {
  migrateOnDeviceLlmCatalogIfNeeded()
  return normalizeOnDeviceLlmPrefs(readRaw())
}

function sameLlmPrefs(a: OnDeviceLlmPrefs, b: OnDeviceLlmPrefs): boolean {
  if (a.activeModelId !== b.activeModelId) return false
  if (a.lightAppUsesOnDevice !== b.lightAppUsesOnDevice) return false
  if (a.preferredCapabilityTier !== b.preferredCapabilityTier) return false
  if (a.installedModelIds.length !== b.installedModelIds.length) return false
  const set = new Set(a.installedModelIds)
  return b.installedModelIds.every((id) => set.has(id))
}

export function saveOnDeviceLlmPrefs(
  next: Partial<OnDeviceLlmPrefs>,
): OnDeviceLlmPrefs {
  const cur = loadOnDeviceLlmPrefs()
  const merged = normalizeOnDeviceLlmPrefs({
    ...cur,
    ...next,
  })
  if (sameLlmPrefs(cur, merged)) return cur
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(merged))
  }
  emit()
  return merged
}

export function markOnDeviceModelInstalled(
  modelId: string,
  opts?: { select?: boolean },
): OnDeviceLlmPrefs {
  if (!isStoredOnDeviceModelId(modelId)) return loadOnDeviceLlmPrefs()
  const cur = loadOnDeviceLlmPrefs()
  const installed = cur.installedModelIds.includes(modelId)
    ? cur.installedModelIds
    : [...cur.installedModelIds, modelId]
  const patch: Partial<OnDeviceLlmPrefs> = { installedModelIds: installed }
  if (opts?.select === true) {
    patch.activeModelId = modelId
    patch.lightAppUsesOnDevice = true
    patch.preferredCapabilityTier =
      capabilityTierForModelId(modelId) || cur.preferredCapabilityTier
  }
  const next = saveOnDeviceLlmPrefs(patch)
  if (opts?.select === true && getSuggestedOnDeviceModelId() === modelId) {
    clearSuggestedOnDeviceModelId()
  }
  return next
}

/** Manual Load is an explicit selection — do not leave a stale 2B active id. */
export function markOnDeviceModelActive(modelId: string): OnDeviceLlmPrefs {
  if (!isStoredOnDeviceModelId(modelId)) return loadOnDeviceLlmPrefs()
  return saveOnDeviceLlmPrefs({
    activeModelId: modelId,
    lightAppUsesOnDevice: true,
    preferredCapabilityTier:
      capabilityTierForModelId(modelId) || loadOnDeviceLlmPrefs().preferredCapabilityTier,
  })
}

/**
 * Remember the answer-capability pick. If that tier’s pack is installed,
 * update active id — never unload a model that is already in RAM.
 */
export function applyOnDeviceCapabilityTier(
  tier: OnDeviceCapabilityTier,
): OnDeviceLlmPrefs {
  if (!isOnDeviceCapabilityTier(tier)) return loadOnDeviceLlmPrefs()
  const cur = loadOnDeviceLlmPrefs()
  const installed = installedModelIdForCapabilityTier(tier, cur.installedModelIds)
  return saveOnDeviceLlmPrefs({
    preferredCapabilityTier: tier,
    activeModelId: installed || cur.activeModelId,
    lightAppUsesOnDevice: true,
  })
}

export function markOnDeviceModelRemoved(modelId: string): OnDeviceLlmPrefs {
  const cur = loadOnDeviceLlmPrefs()
  const installed = cur.installedModelIds.filter((id) => id !== modelId)
  const nextActive =
    cur.activeModelId === modelId ? installed[0] || '' : cur.activeModelId
  return saveOnDeviceLlmPrefs({
    installedModelIds: installed,
    activeModelId: nextActive,
    lightAppUsesOnDevice: Boolean(nextActive) && cur.lightAppUsesOnDevice,
    preferredCapabilityTier:
      capabilityTierForModelId(nextActive) || cur.preferredCapabilityTier,
  })
}
