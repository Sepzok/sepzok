/** Home / dock icon plate: app color (white when missing) or translucent glass. */

import { addHostCustomEventListener } from './bridgeChannel.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'

export type LauncherIconPlateMode = 'app' | 'transparent'

export const HOST_LAUNCHER_ICON_PLATE_KEY = 'sepzok.launcherIconPlate.v1'
export const HOST_LAUNCHER_ICON_PLATE_CHANGE_EVENT =
  'sepzok-launcher-icon-plate-change'
/** Factory default: opaque app tiles; missing background → white. */
export const DEFAULT_LAUNCHER_ICON_PLATE: LauncherIconPlateMode = 'app'

const MODES = new Set<string>(['app', 'transparent'])

export function isLauncherIconPlateMode(
  value: unknown,
): value is LauncherIconPlateMode {
  return typeof value === 'string' && MODES.has(value)
}

export function loadLauncherIconPlate(): LauncherIconPlateMode {
  try {
    const raw = hostStorageGet(HOST_LAUNCHER_ICON_PLATE_KEY)
    if (isLauncherIconPlateMode(raw)) return raw
  } catch {
    /* ignore */
  }
  return DEFAULT_LAUNCHER_ICON_PLATE
}

export function saveLauncherIconPlate(mode: LauncherIconPlateMode): void {
  if (!isLauncherIconPlateMode(mode)) {
    throw new Error(`无效图标背景：${String(mode)}`)
  }
  try {
    hostStorageSet(HOST_LAUNCHER_ICON_PLATE_KEY, mode)
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_LAUNCHER_ICON_PLATE_CHANGE_EVENT, {
        detail: { mode },
      }),
    )
  }
}

export function subscribeLauncherIconPlate(
  callback: (mode: LauncherIconPlateMode) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(loadLauncherIconPlate())
  const stop = addHostCustomEventListener(
    HOST_LAUNCHER_ICON_PLATE_CHANGE_EVENT,
    handler,
  )
  window.addEventListener('storage', handler)
  return () => {
    stop()
    window.removeEventListener('storage', handler)
  }
}
