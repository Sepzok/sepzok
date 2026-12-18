/**
 * Host data repairs that run once after an app update (visible progress when work).
 * Append new entries to HOST_DATA_REPAIRS; applied ids stay in hostStorage.
 */
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { lightAppHostGlobalRepair } from './lightAppHostGlobalRepair.ts'

export const HOST_DATA_REPAIRS_APPLIED_KEY = 'sepzok.hostDataRepairs.applied'

export type HostDataRepairProgress = {
  appName: string
  current: number
  total: number
}

export type HostDataRepairTarget = {
  id: string
  name: string
}

export type HostDataRepair = {
  id: string
  /** Collect apps that still need this repair (no writes). */
  collectTargets: () => Promise<HostDataRepairTarget[]>
  /** Apply to the given targets. Throws on failure; does not mark applied. */
  apply: (
    targets: HostDataRepairTarget[],
    onProgress: (progress: HostDataRepairProgress) => void,
  ) => Promise<void>
}

export const HOST_DATA_REPAIRS: readonly HostDataRepair[] = [
  lightAppHostGlobalRepair,
]

function parseAppliedIds(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
  } catch {
    return []
  }
}

export function listAppliedRepairIds(): string[] {
  try {
    return parseAppliedIds(hostStorageGet(HOST_DATA_REPAIRS_APPLIED_KEY))
  } catch {
    return []
  }
}

export function isRepairApplied(id: string): boolean {
  return listAppliedRepairIds().includes(id)
}

export function markRepairApplied(id: string): void {
  const next = new Set(listAppliedRepairIds())
  next.add(id)
  hostStorageSet(HOST_DATA_REPAIRS_APPLIED_KEY, JSON.stringify([...next]))
}

export function listPendingRepairs(): HostDataRepair[] {
  const applied = new Set(listAppliedRepairIds())
  return HOST_DATA_REPAIRS.filter((repair) => !applied.has(repair.id))
}
