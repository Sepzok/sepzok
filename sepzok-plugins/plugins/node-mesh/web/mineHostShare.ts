/**
 * Preferences: allow other mine devices to use this device's host engines / sensors.
 */
import { hostStorageGet, hostStorageSet } from '../../../src/lib/hostStorage.ts'
import {
  isOpenAppReplicaAvailable,
  setNativeHostSharePrefs,
} from '../../../src/lib/replicaBridge.ts'

export const MINE_HOST_SHARE_KEY = 'sepzok.mineHostShare.v1'

export type MineHostSharePrefs = {
  /** SLM / OCR / image / on-device speech infer */
  allowCompute: boolean
  /** Mic / camera sessions */
  allowSensors: boolean
  /** Session-data (dsh-session-data) host-rpc */
  allowSession: boolean
}

const DEFAULTS: MineHostSharePrefs = {
  allowCompute: true,
  allowSensors: false,
  allowSession: false,
}

export function loadMineHostSharePrefs(): MineHostSharePrefs {
  try {
    const raw = hostStorageGet(MINE_HOST_SHARE_KEY)
    if (!raw) return { ...DEFAULTS }
    const parsed = JSON.parse(raw) as Partial<MineHostSharePrefs>
    return {
      allowCompute:
        typeof parsed.allowCompute === 'boolean'
          ? parsed.allowCompute
          : DEFAULTS.allowCompute,
      allowSensors:
        typeof parsed.allowSensors === 'boolean'
          ? parsed.allowSensors
          : DEFAULTS.allowSensors,
      allowSession:
        typeof parsed.allowSession === 'boolean'
          ? parsed.allowSession
          : DEFAULTS.allowSession,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveMineHostSharePrefs(
  next: Partial<MineHostSharePrefs>,
): MineHostSharePrefs {
  const cur = loadMineHostSharePrefs()
  const merged: MineHostSharePrefs = {
    allowCompute:
      typeof next.allowCompute === 'boolean'
        ? next.allowCompute
        : cur.allowCompute,
    allowSensors:
      typeof next.allowSensors === 'boolean'
        ? next.allowSensors
        : cur.allowSensors,
    allowSession:
      typeof next.allowSession === 'boolean'
        ? next.allowSession
        : cur.allowSession,
  }
  hostStorageSet(MINE_HOST_SHARE_KEY, JSON.stringify(merged))
  // Mirror to native SharedPreferences / UserDefaults for replica HTTP gates.
  if (isOpenAppReplicaAvailable()) {
    void setNativeHostSharePrefs(merged).catch(() => {
      /* web / probe */
    })
  }
  return merged
}
