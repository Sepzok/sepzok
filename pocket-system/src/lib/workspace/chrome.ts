import {
  APP_CATEGORIES_KEY,
  LAST_PHONE_KEY,
  LAST_SESSION_KEY,
  LAYOUT_STORAGE_KEY,
  RECENT_APPS_KEY,
  SKIN_STORAGE_KEY,
  SPEECH_IO_PREF_KEY,
} from '../storageKeys.ts'
import { joinRel } from '../durableStore/paths.ts'
import { readJson, writeJsonAtomic } from '../durableStore/vfs.ts'
import type { Vfs } from '../durableStore/vfs.ts'
import { workspaceDir } from './id.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

const ACTIVE_HOME_KEY = 'sepzok.activeHomeAppId'
const LAST_APP_KEY = 'sepzok.lastAppId'

/** Non-secret host chrome. Settings/connections stay in SecureStore. */
export const WORKSPACE_CHROME_KEYS = [
  APP_CATEGORIES_KEY,
  RECENT_APPS_KEY,
  LAST_SESSION_KEY,
  SKIN_STORAGE_KEY,
  LAYOUT_STORAGE_KEY,
  SPEECH_IO_PREF_KEY,
  ACTIVE_HOME_KEY,
  LAST_APP_KEY,
  LAST_PHONE_KEY,
] as const

export type WorkspaceChrome = Partial<Record<string, string>>

export function chromePath(workspaceId: string): string {
  return joinRel(workspaceDir(workspaceId), 'chrome.json')
}

function lsGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return hostStorageGet(key)
  } catch {
    return null
  }
}

function lsSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageSet(key, value)
  } catch {
    /* ignore */
  }
}

function lsRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    hostStorageRemove(key)
  } catch {
    /* ignore */
  }
}

export function snapshotLiveChrome(): WorkspaceChrome {
  const out: WorkspaceChrome = {}
  for (const key of WORKSPACE_CHROME_KEYS) {
    const value = lsGet(key)
    if (value != null) out[key] = value
  }
  return out
}

export function applyLiveChrome(chrome: WorkspaceChrome | null): void {
  const next = chrome || {}
  for (const key of WORKSPACE_CHROME_KEYS) {
    const value = next[key]
    if (typeof value === 'string') lsSet(key, value)
    else lsRemove(key)
  }
}

export async function parkChrome(root: Vfs, workspaceId: string): Promise<void> {
  await writeJsonAtomic(root, chromePath(workspaceId), snapshotLiveChrome())
}

export async function restoreChrome(root: Vfs, workspaceId: string): Promise<void> {
  const stored = await readJson<WorkspaceChrome>(root, chromePath(workspaceId))
  applyLiveChrome(stored)
}

export async function copyChrome(
  root: Vfs,
  fromId: string,
  toId: string,
): Promise<void> {
  const stored = await readJson<WorkspaceChrome>(root, chromePath(fromId))
  await writeJsonAtomic(root, chromePath(toId), stored || {})
}
