import { isOnDeviceOcrPackId } from './ids.ts'
import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'

const STORAGE_KEY = 'sepzok.ocr.ondevice.v1'
export const ONDEVICE_OCR_CHANGE_EVENT = 'sepzok-ocr-ondevice-changed'

export type OnDeviceOcrPrefs = {
  installedPackIds: string[]
  activePackId: string
}

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_OCR_CHANGE_EVENT))
}

function readRaw(): Partial<OnDeviceOcrPrefs> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Partial<OnDeviceOcrPrefs>
  } catch {
    return {}
  }
}

export function loadOnDeviceOcrPrefs(): OnDeviceOcrPrefs {
  const raw = readRaw()
  const installed = Array.isArray(raw.installedPackIds)
    ? raw.installedPackIds.filter(
        (id): id is string => typeof id === 'string' && isOnDeviceOcrPackId(id),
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

function save(prefs: OnDeviceOcrPrefs): OnDeviceOcrPrefs {
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(STORAGE_KEY, JSON.stringify(prefs))
  }
  emit()
  return prefs
}

export function markOnDeviceOcrPackInstalled(
  packId: string,
  opts?: { select?: boolean },
): OnDeviceOcrPrefs {
  const cur = loadOnDeviceOcrPrefs()
  const id = packId.trim()
  if (!isOnDeviceOcrPackId(id)) return cur
  const installed = [...new Set([...cur.installedPackIds, id])]
  const select = opts?.select !== false
  return save({
    installedPackIds: installed,
    activePackId: select ? id : cur.activePackId,
  })
}

export function markOnDeviceOcrPackActive(packId: string): OnDeviceOcrPrefs {
  const cur = loadOnDeviceOcrPrefs()
  const id = packId.trim()
  if (!id) return save({ ...cur, activePackId: '' })
  if (!cur.installedPackIds.includes(id)) return cur
  return save({ ...cur, activePackId: id })
}

export function markOnDeviceOcrPackRemoved(packId: string): OnDeviceOcrPrefs {
  const cur = loadOnDeviceOcrPrefs()
  const installed = cur.installedPackIds.filter((id) => id !== packId)
  return save({
    installedPackIds: installed,
    activePackId: installed.includes(cur.activePackId) ? cur.activePackId : installed[0] || '',
  })
}
