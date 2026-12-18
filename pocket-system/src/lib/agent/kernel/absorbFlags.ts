/** Standard-app (official.app) loop extras. Off unless storage is exactly `1`. */

import {
  hostStorageGet,
  hostStorageRemove,
  hostStorageSet,
} from '../../hostStorage.ts'
import { notifyStudioDevPrefs } from '../../studio/devPrefs.ts'
import { OFFICIAL_HARNESS_IDS } from '../harnessPacks/types.ts'

export const ABSORB_FLAG_KEYS = {
  parallel: 'sepzok.dev.toolParallel',
  jobs: 'sepzok.dev.bgJobs',
  barge: 'sepzok.dev.busyBarge',
  explore: 'sepzok.dev.exploreReadonly',
} as const

export type AbsorbFlagName = keyof typeof ABSORB_FLAG_KEYS

export type AbsorbFlags = {
  parallel: boolean
  jobs: boolean
  barge: boolean
  explore: boolean
}

const listeners = new Set<() => void>()
let testFlags: AbsorbFlags | null = null

function notify(): void {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

function storageOn(key: string): boolean {
  try {
    return hostStorageGet(key) === '1'
  } catch {
    return false
  }
}

export function readAbsorbFlags(): AbsorbFlags {
  if (testFlags) return { ...testFlags }
  return {
    parallel: storageOn(ABSORB_FLAG_KEYS.parallel),
    jobs: storageOn(ABSORB_FLAG_KEYS.jobs),
    barge: storageOn(ABSORB_FLAG_KEYS.barge),
    explore: storageOn(ABSORB_FLAG_KEYS.explore),
  }
}

export function isAbsorbFlagOn(name: AbsorbFlagName): boolean {
  return readAbsorbFlags()[name]
}

export function absorbPlusSwitchKeys(
  packId: string | undefined,
): AbsorbFlagName[] {
  return packId === OFFICIAL_HARNESS_IDS.app
    ? ['parallel', 'jobs', 'barge', 'explore']
    : []
}

/** Only official.app (plus-menu「标准」) honors these prefs. */
export function readAbsorbFlagsForPack(
  packId: string | undefined,
): AbsorbFlags {
  if (packId !== OFFICIAL_HARNESS_IDS.app) return absorbFlagsAllOff()
  return readAbsorbFlags()
}

export function setAbsorbFlag(name: AbsorbFlagName, on: boolean): void {
  const key = ABSORB_FLAG_KEYS[name]
  try {
    if (on) hostStorageSet(key, '1')
    else hostStorageRemove(key)
  } catch {
    /* ignore */
  }
  notify()
  notifyStudioDevPrefs()
}

export function subscribeAbsorbFlags(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** Test hook. `null` restores storage / default-off. */
export function installAbsorbFlagsForTests(flags: AbsorbFlags | null): void {
  testFlags = flags ? { ...flags } : null
}

export function absorbFlagsAllOff(): AbsorbFlags {
  return { parallel: false, jobs: false, barge: false, explore: false }
}

export function absorbFlagsAllOn(): AbsorbFlags {
  return { parallel: true, jobs: true, barge: true, explore: true }
}
