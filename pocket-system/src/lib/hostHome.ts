import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
/** Default host home: in-use list vs optional home-preset iframe. */

export type HostHomeMode = 'list' | 'preset'

export const HOST_HOME_KEY = 'sepzok.hostHome.v1'
export const HOST_HOME_PLUGIN_KEY = 'sepzok.hostHomePlugin.v1'
export const HOST_HOME_CHANGE_EVENT = 'pocket-host-home-change'
export const DEFAULT_HOME_PLUGIN_ID = 'home-in-use'

export function loadHostHomeMode(): HostHomeMode {
  try {
    const raw = hostStorageGet(HOST_HOME_KEY)
    if (raw === 'preset') return 'preset'
  } catch {
    /* ignore */
  }
  return 'list'
}

export function loadHomePluginId(): string {
  try {
    const raw = hostStorageGet(HOST_HOME_PLUGIN_KEY)
    if (raw && /^home-(in-use|v[1-6])$/.test(raw)) return raw
  } catch {
    /* ignore */
  }
  return loadHostHomeMode() === 'preset' ? 'home-v1' : DEFAULT_HOME_PLUGIN_ID
}

export function saveHomePluginId(id: string): void {
  try {
    hostStorageSet(HOST_HOME_PLUGIN_KEY, id)
  } catch {
    /* ignore */
  }
  saveHostHomeMode(id === DEFAULT_HOME_PLUGIN_ID ? 'list' : 'preset')
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_HOME_CHANGE_EVENT, { detail: { pluginId: id } }),
    )
  }
}

export function saveHostHomeMode(mode: HostHomeMode): void {
  try {
    hostStorageSet(HOST_HOME_KEY, mode)
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_HOME_CHANGE_EVENT, { detail: { mode } }),
    )
  }
}

export function subscribeHostHomeMode(
  callback: (mode: HostHomeMode) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(loadHostHomeMode())
  window.addEventListener(HOST_HOME_CHANGE_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(HOST_HOME_CHANGE_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}
