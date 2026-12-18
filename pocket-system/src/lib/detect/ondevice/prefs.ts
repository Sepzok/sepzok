import { isOnDeviceDetectPackId } from './ids.ts'
import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'

const STORAGE_KEY = 'sepzok.detect.ondevice.v1'
export const ONDEVICE_DETECT_CHANGE_EVENT = 'sepzok-detect-ondevice-changed'

export type OnDeviceDetectPrefs = {
  installedPackIds: string[]
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_DETECT_CHANGE_EVENT))
}

function readRaw(): Partial<OnDeviceDetectPrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceDetectPrefs>
  } catch {
    return {}
  }
}

export function loadOnDeviceDetectPrefs(): OnDeviceDetectPrefs {
  const raw = readRaw()
  const installed = Array.isArray(raw.installedPackIds)
    ? raw.installedPackIds.filter(
        (id): id is string => typeof id === 'string' && isOnDeviceDetectPackId(id),
      )
    : []
  return { installedPackIds: [...new Set(installed)] }
}

function save(prefs: OnDeviceDetectPrefs): OnDeviceDetectPrefs {
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(prefs))
  }
  emit()
  return prefs
}

export function markOnDeviceDetectPackInstalled(packId: string): OnDeviceDetectPrefs {
  const cur = loadOnDeviceDetectPrefs()
  const id = packId.trim()
  if (!isOnDeviceDetectPackId(id)) return cur
  return save({
    installedPackIds: [...new Set([...cur.installedPackIds, id])],
  })
}

export function markOnDeviceDetectPackRemoved(packId: string): OnDeviceDetectPrefs {
  const cur = loadOnDeviceDetectPrefs()
  return save({
    installedPackIds: cur.installedPackIds.filter((id) => id !== packId),
  })
}
