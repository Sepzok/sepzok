/**
 * Host modules (画素材 / 方块世界): only when the channel capability is on.
 * Unfinished modules stay off on every shipping tier — no developer unlock.
 */

import { capabilityOn } from '../capability/query.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

export type HostModuleId = 'draw' | 'voxel'

const CAP_BY_MODULE: Record<HostModuleId, 'module.draw' | 'module.voxel'> = {
  draw: 'module.draw',
  voxel: 'module.voxel',
}

const STORAGE_KEYS: Record<HostModuleId, string> = {
  draw: 'sepzok.debug.hostModule.draw',
  voxel: 'sepzok.debug.hostModule.voxel',
}

const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function subscribeHostModulePreview(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function hostModuleStorageKey(id: HostModuleId): string {
  return STORAGE_KEYS[id]
}

/** Legacy storage flag — ignored unless the shipping cap is on. */
export function isHostModulePreviewOn(id: HostModuleId): boolean {
  try {
    return hostStorageGet(STORAGE_KEYS[id]) === '1'
  } catch {
    return false
  }
}

export function setHostModulePreviewOn(id: HostModuleId, on: boolean): void {
  if (!capabilityOn(CAP_BY_MODULE[id])) {
    try {
      hostStorageRemove(STORAGE_KEYS[id])
    } catch {
      /* ignore */
    }
    notify()
    return
  }
  try {
    if (on) hostStorageSet(STORAGE_KEYS[id], '1')
    else hostStorageRemove(STORAGE_KEYS[id])
  } catch {
    /* ignore */
  }
  notify()
}

/** Enabled only when the channel capability is on. */
export function isHostModuleEnabled(id: HostModuleId): boolean {
  return capabilityOn(CAP_BY_MODULE[id])
}

/** No developer unlock while modules stay unfinished / off in the matrix. */
export function showHostModulePreviewSwitches(_env?: ImportMetaEnv): boolean {
  return false
}
