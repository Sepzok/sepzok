/**
 * User enable/disable for host-affecting official plugins (bottom tabs, gates, etc.).
 */
import { getRegisteredHostPlugin, listRegisteredHostPlugins } from './context.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export const STORAGE_KEY = 'sepzok.hostPluginPrefs.v1'
export const HOST_PLUGIN_PREFS_EVENT = 'pocket-host-plugin-prefs-changed'

type Prefs = {
  enabled: Record<string, boolean>
}

let memoryPrefs: Prefs | null = null

function readPrefs(): Prefs {
  if (typeof localStorage === 'undefined') {
    return memoryPrefs ?? { enabled: {} }
  }
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return { enabled: {} }
    const parsed = JSON.parse(raw) as Prefs
    if (!parsed || typeof parsed !== 'object' || !parsed.enabled) {
      return { enabled: {} }
    }
    return { enabled: { ...parsed.enabled } }
  } catch {
    return { enabled: {} }
  }
}

function writePrefs(prefs: Prefs): void {
  if (typeof localStorage === 'undefined') {
    memoryPrefs = prefs
  } else {
    hostStorageSet(STORAGE_KEY, JSON.stringify(prefs))
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(HOST_PLUGIN_PREFS_EVENT))
  }
}

export function defaultHostPluginEnabled(pluginId: string): boolean {
  const def = getRegisteredHostPlugin(pluginId)
  if (!def?.hostUserToggle) return true
  return def.hostUserToggle.defaultEnabled
}

export function isHostPluginUserEnabled(pluginId: string): boolean {
  const prefs = readPrefs()
  if (Object.prototype.hasOwnProperty.call(prefs.enabled, pluginId)) {
    return prefs.enabled[pluginId] === true
  }
  return defaultHostPluginEnabled(pluginId)
}

export function setHostPluginUserEnabled(
  pluginId: string,
  enabled: boolean,
): void {
  const prefs = readPrefs()
  prefs.enabled[pluginId] = enabled
  writePrefs(prefs)
}

export function listHostUserTogglePluginIds(): string[] {
  return listRegisteredHostPlugins()
    .filter((p) => p.hostUserToggle)
    .map((p) => p.id)
}

export function subscribeHostPluginPrefs(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(HOST_PLUGIN_PREFS_EVENT, listener)
  return () => window.removeEventListener(HOST_PLUGIN_PREFS_EVENT, listener)
}

export function resetHostPluginPrefsForTests(): void {
  memoryPrefs = null
  try {
    if (typeof localStorage !== 'undefined') {
      hostStorageRemove(STORAGE_KEY)
    }
  } catch {
    /* ignore */
  }
}
