import { isOnDeviceImagePackId } from './ids.ts'
import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'

const STORAGE_KEY = 'sepzok.image.ondevice.v1'
export const ONDEVICE_IMAGE_CHANGE_EVENT = 'pocket-image-ondevice-changed'

export type OnDeviceImagePrefs = {
  installedPackIds: string[]
  activePackId: string
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_IMAGE_CHANGE_EVENT))
}

function readRaw(): Partial<OnDeviceImagePrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceImagePrefs>
  } catch {
    return {}
  }
}

export function loadOnDeviceImagePrefs(): OnDeviceImagePrefs {
  const raw = readRaw()
  const installed = Array.isArray(raw.installedPackIds)
    ? raw.installedPackIds.filter(
        (id): id is string => typeof id === 'string' && isOnDeviceImagePackId(id),
      )
    : []
  const unique = [...new Set(installed)]
  const hasActiveKey = typeof raw.activePackId === 'string'
  const activeRaw = hasActiveKey ? raw.activePackId.trim() : ''
  let active = ''
  if (activeRaw && unique.includes(activeRaw)) {
    active = activeRaw
  } else if (!hasActiveKey) {
    active = unique[0] || ''
  }
  return { installedPackIds: unique, activePackId: active }
}

function save(prefs: OnDeviceImagePrefs): OnDeviceImagePrefs {
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(prefs))
  }
  emit()
  return prefs
}

export function markOnDeviceImagePackInstalled(
  packId: string,
  opts?: { select?: boolean },
): OnDeviceImagePrefs {
  const cur = loadOnDeviceImagePrefs()
  const id = packId.trim()
  if (!isOnDeviceImagePackId(id)) return cur
  const installed = [...new Set([...cur.installedPackIds, id])]
  const select = opts?.select !== false
  return save({
    installedPackIds: installed,
    activePackId: select ? id : cur.activePackId,
  })
}

export function markOnDeviceImagePackActive(packId: string): OnDeviceImagePrefs {
  const cur = loadOnDeviceImagePrefs()
  const id = packId.trim()
  if (!id) return save({ ...cur, activePackId: '' })
  if (!cur.installedPackIds.includes(id)) return cur
  return save({ ...cur, activePackId: id })
}

export function markOnDeviceImagePackRemoved(packId: string): OnDeviceImagePrefs {
  const cur = loadOnDeviceImagePrefs()
  const installed = cur.installedPackIds.filter((id) => id !== packId)
  return save({
    installedPackIds: installed,
    activePackId: installed.includes(cur.activePackId) ? cur.activePackId : installed[0] || '',
  })
}
