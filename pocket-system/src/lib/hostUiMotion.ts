/** Host bottom-tab enter/exit motion speed preference. */

import { hostStorageGet, hostStorageSet } from './hostStorage.ts'

export type HostUiMotionSpeed = 'off' | 'slow' | 'standard' | 'fast'

export const HOST_UI_MOTION_KEY = 'sepzok.hostUiMotion.v1'
export const HOST_UI_MOTION_CHANGE_EVENT = 'sepzok-host-ui-motion-change'
export const DEFAULT_HOST_UI_MOTION: HostUiMotionSpeed = 'standard'

/** Nominal CSS durations (ms) for `.host-launcher-app` --host-launcher-ms. */
export const HOST_UI_MOTION_DURATION_MS: Record<HostUiMotionSpeed, number> = {
  off: 0,
  fast: 180,
  standard: 320,
  slow: 640,
}

const SPEEDS = new Set<string>(['off', 'slow', 'standard', 'fast'])

export function isHostUiMotionSpeed(value: unknown): value is HostUiMotionSpeed {
  return typeof value === 'string' && SPEEDS.has(value)
}

export function hostUiMotionDurationMs(
  speed: HostUiMotionSpeed = loadHostUiMotion(),
): number {
  return HOST_UI_MOTION_DURATION_MS[speed]
}

/** Effective launcher transition ms; OS reduced-motion wins over the pref. */
export function resolveHostLauncherTransitionMs(input?: {
  speed?: HostUiMotionSpeed
  reducedMotion?: boolean
}): number {
  if (input?.reducedMotion) return 0
  return hostUiMotionDurationMs(input?.speed ?? loadHostUiMotion())
}

export function loadHostUiMotion(): HostUiMotionSpeed {
  try {
    const raw = hostStorageGet(HOST_UI_MOTION_KEY)
    if (isHostUiMotionSpeed(raw)) return raw
  } catch {
    /* ignore */
  }
  return DEFAULT_HOST_UI_MOTION
}

export function applyHostUiMotionToDocument(
  speed: HostUiMotionSpeed = loadHostUiMotion(),
): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.hostUiMotion = speed
}

export function saveHostUiMotion(speed: HostUiMotionSpeed): void {
  if (!isHostUiMotionSpeed(speed)) {
    throw new Error(`无效切换动画速度：${String(speed)}`)
  }
  try {
    hostStorageSet(HOST_UI_MOTION_KEY, speed)
  } catch {
    /* ignore */
  }
  applyHostUiMotionToDocument(speed)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_UI_MOTION_CHANGE_EVENT, { detail: { speed } }),
    )
  }
}

export function subscribeHostUiMotion(
  callback: (speed: HostUiMotionSpeed) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(loadHostUiMotion())
  window.addEventListener(HOST_UI_MOTION_CHANGE_EVENT, handler)
  window.addEventListener('storage', handler)
  return () => {
    window.removeEventListener(HOST_UI_MOTION_CHANGE_EVENT, handler)
    window.removeEventListener('storage', handler)
  }
}

export function installHostUiMotionRuntime(): () => void {
  applyHostUiMotionToDocument()
  return subscribeHostUiMotion((speed) => {
    applyHostUiMotionToDocument(speed)
  })
}
