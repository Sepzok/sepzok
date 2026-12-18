import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
const KEY = 'sepzok.activeSceneId.v1'

export function getActiveSceneId(): string | null {
  try {
    const v = hostStorageGet(KEY)
    return v && v.trim() ? v.trim() : null
  } catch {
    return null
  }
}

export function setActiveSceneId(id: string | null): void {
  try {
    if (!id) hostStorageRemove(KEY)
    else hostStorageSet(KEY, id)
  } catch {
    /* ignore */
  }
  window.dispatchEvent(
    new CustomEvent('sepzap-active-scene-changed', { detail: { id } }),
  )
}
