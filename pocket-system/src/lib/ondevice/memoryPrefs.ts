import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
const STORAGE_KEY = 'sepzok.ondevice.memory.v1'
export const ONDEVICE_MEMORY_CHANGE_EVENT = 'pocket-ondevice-memory-changed'

export type OnDeviceMemoryPrefs = {
  /** Do not load LLM weights until first chat (default on). */
  lazyLoadLlm: boolean
  /** Release loaded models when the app goes to background. */
  autoUnloadOnBackground: boolean
  /** Release loaded models when Android signals low memory. */
  autoUnloadOnLowMemory: boolean
}

const DEFAULT_PREFS: OnDeviceMemoryPrefs = {
  lazyLoadLlm: true,
  autoUnloadOnBackground: true,
  autoUnloadOnLowMemory: true,
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_MEMORY_CHANGE_EVENT))
}

function readRaw(): Partial<OnDeviceMemoryPrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceMemoryPrefs>
  } catch {
    return {}
  }
}

export function normalizeOnDeviceMemoryPrefs(
  raw: Partial<OnDeviceMemoryPrefs> = {},
): OnDeviceMemoryPrefs {
  return {
    lazyLoadLlm:
      typeof raw.lazyLoadLlm === 'boolean'
        ? raw.lazyLoadLlm
        : DEFAULT_PREFS.lazyLoadLlm,
    autoUnloadOnBackground:
      typeof raw.autoUnloadOnBackground === 'boolean'
        ? raw.autoUnloadOnBackground
        : DEFAULT_PREFS.autoUnloadOnBackground,
    autoUnloadOnLowMemory:
      typeof raw.autoUnloadOnLowMemory === 'boolean'
        ? raw.autoUnloadOnLowMemory
        : DEFAULT_PREFS.autoUnloadOnLowMemory,
  }
}

export function loadOnDeviceMemoryPrefs(): OnDeviceMemoryPrefs {
  return normalizeOnDeviceMemoryPrefs(readRaw())
}

export function saveOnDeviceMemoryPrefs(
  next: Partial<OnDeviceMemoryPrefs>,
): OnDeviceMemoryPrefs {
  const merged = normalizeOnDeviceMemoryPrefs({
    ...loadOnDeviceMemoryPrefs(),
    ...next,
  })
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(merged))
  }
  emit()
  return merged
}
