import { isBridgeSource } from './bridgeChannel.ts'
import {
  emptyShakeAccel,
  noteShakeSample,
  type ShakeAccel,
} from './shakeDetect.ts'
import type { MotionSample } from './motionFrame.ts'
import {
  addMotionSampleListener,
  getMotionCapabilities,
  requestMotionPermission,
  startMotion,
  stopMotion,
  type MotionCapabilities,
  type MotionPermission,
  type MotionStartResult,
} from './motionHost.ts'

export type ShakeEvent = {
  t: number
  strength: number
}

export type ShakeStartResult = MotionStartResult

export type ShakeBridgeMethod =
  | 'getCapabilities'
  | 'requestPermission'
  | 'start'
  | 'stop'

export interface ShakeBridgeRequest {
  source: 'sepzok-shake'
  type: 'request'
  id: number
  method: ShakeBridgeMethod
  params?: Record<string, unknown>
}

type ShakeListener = (event: ShakeEvent) => void

const shakeListeners = new Set<ShakeListener>()
let accel: ShakeAccel = emptyShakeAccel()
let listenStop: (() => void) | null = null

export function processShakeSample(sample: MotionSample): ShakeEvent | null {
  if (sample.ax == null || sample.ay == null || sample.az == null) return null
  const now =
    typeof sample.t === 'number' && Number.isFinite(sample.t) ? sample.t : Date.now()
  const result = noteShakeSample(accel, now, {
    x: sample.ax,
    y: sample.ay,
    z: sample.az,
  })
  accel = result.next
  if (!result.fire || result.strength == null) return null
  return { t: now, strength: result.strength }
}

function resetShakeDetector(): void {
  accel = emptyShakeAccel()
  if (listenStop) {
    listenStop()
    listenStop = null
  }
}

function notifyShake(event: ShakeEvent): void {
  for (const fn of shakeListeners) {
    try {
      fn(event)
    } catch {
      /* game loop must not throw */
    }
  }
}

export function addShakeListener(fn: ShakeListener): () => void {
  shakeListeners.add(fn)
  return () => {
    shakeListeners.delete(fn)
  }
}

export async function startShake(): Promise<ShakeStartResult> {
  const started = await startMotion(60, 'shake')
  if (!started.ok) return started
  if (!listenStop) {
    accel = emptyShakeAccel()
    listenStop = addMotionSampleListener((sample) => {
      const event = processShakeSample(sample)
      if (event) notifyShake(event)
    })
  }
  return started
}

export function stopShake(): { ok: boolean } {
  resetShakeDetector()
  return stopMotion('shake')
}

export function releaseAllShake(): void {
  shakeListeners.clear()
  stopShake()
}

export function getShakeCapabilities(): MotionCapabilities {
  return getMotionCapabilities()
}

export async function requestShakePermission(): Promise<MotionPermission> {
  return requestMotionPermission()
}

export function isShakeBridgeRequest(data: unknown): data is ShakeBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ShakeBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzok-shake') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleShakeBridgeRequest(
  req: ShakeBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'getCapabilities':
      return getShakeCapabilities()
    case 'requestPermission':
      return requestShakePermission()
    case 'start':
      return startShake()
    case 'stop':
      return stopShake()
    default:
      return { ok: false, reason: `unknown:${String((req as ShakeBridgeRequest).method)}` }
  }
}
