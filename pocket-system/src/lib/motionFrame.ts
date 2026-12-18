/** Device-natural IMU frame shared by Android and iOS host bridges. */

export const STANDARD_G = 9.80665

export type MotionHz = 15 | 30 | 60

export type MotionPermission = 'granted' | 'denied' | 'prompt' | 'unsupported'

export type MotionReason = 'preview' | 'permission' | 'unsupported' | 'idle'

export interface MotionSample {
  t: number
  ax: number | null
  ay: number | null
  az: number | null
  gx: number | null
  gy: number | null
  gz: number | null
  alpha: number | null
  beta: number | null
  gamma: number | null
}

/** Clamp to the three game rates. Values above 60 stay at 60 (no high-rate permission). */
export function clampMotionHz(raw: unknown): MotionHz {
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n)) return 60
  if (n <= 15) return 15
  if (n <= 30) return 30
  return 60
}

/**
 * iOS CMAcceleration / gravity is in G, +Z toward the user.
 * Face-up gravity is (0, 0, -1). Android TYPE_ACCELEROMETER face-up is +Z ≈ +g.
 */
function signedG(g: number): number {
  const n = -g * STANDARD_G
  return n === 0 ? 0 : n
}

export function iosGravityToAndroidAccel(
  gx: number,
  gy: number,
  gz: number,
): { ax: number; ay: number; az: number } {
  return {
    ax: signedG(gx),
    ay: signedG(gy),
    az: signedG(gz),
  }
}

/** Normalize window.orientation / screen.orientation.angle into 0..360. */
export function normalizeScreenAngleDeg(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0
  return ((n % 360) + 360) % 360
}

/**
 * subscribe may omit `ok`; getReading uses `{ ok:true, ax, ay }`.
 * Only `ok === false` is a failed reading. Missing `ok` still steers from ax/ay.
 */
export function steerFromMotionReading(
  reading:
    | { ok?: boolean; ax?: number | null; ay?: number | null }
    | null
    | undefined,
  angleDeg: unknown,
): number {
  if (!reading || reading.ok === false) return 0
  const ax = typeof reading.ax === 'number' ? reading.ax : 0
  const ay = typeof reading.ay === 'number' ? reading.ay : 0
  return screenSteerFromDeviceAccel(ax, ay, angleDeg)
}

/**
 * Device-natural accel → steer toward screen-right, in g (−1..1 typical).
 * Portrait left-side-down is +ax, so steer must negate.
 * 90° landscape uses ay; 270° / −90° uses −ay.
 */
export function screenSteerFromDeviceAccel(
  ax: number,
  ay: number,
  angleDeg: unknown,
): number {
  const angle = normalizeScreenAngleDeg(angleDeg)
  let screenAx = ax
  if (angle > 45 && angle <= 135) screenAx = -ay
  else if (angle > 135 && angle <= 225) screenAx = -ax
  else if (angle > 225 && angle <= 315) screenAx = ay
  return -screenAx / STANDARD_G
}

function finiteOrNull(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
}

/**
 * Host-side DeviceMotionEvent → device-natural accel (m/s², includes gravity).
 * Face-up az ≈ +g. Do not map rotationRate onto gx/gy/gz (axis conventions differ).
 * Returns null when the event has no accelerationIncludingGravity numbers.
 */
export function sampleFromDeviceMotionEvent(
  ev: {
    accelerationIncludingGravity?: {
      x?: number | null
      y?: number | null
      z?: number | null
    } | null
  },
  t = Date.now(),
): MotionSample | null {
  const g = ev.accelerationIncludingGravity
  if (!g) return null
  const ax = finiteOrNull(g.x)
  const ay = finiteOrNull(g.y)
  const az = finiteOrNull(g.z)
  if (ax == null && ay == null && az == null) return null
  return {
    t,
    ax,
    ay,
    az,
    gx: null,
    gy: null,
    gz: null,
    alpha: null,
    beta: null,
    gamma: null,
  }
}

export function emptyMotionSample(t = 0): MotionSample {
  return {
    t,
    ax: null,
    ay: null,
    az: null,
    gx: null,
    gy: null,
    gz: null,
    alpha: null,
    beta: null,
    gamma: null,
  }
}

export function isMotionSample(value: unknown): value is MotionSample {
  if (!value || typeof value !== 'object') return false
  const s = value as MotionSample
  return typeof s.t === 'number' && Number.isFinite(s.t)
}

export function sampleHasHistoryArray(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  return Array.isArray((value as { samples?: unknown }).samples)
}
