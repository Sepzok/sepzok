/** Device shake detection: spikes in acceleration delta inside a short window. */

export const SHAKE_DELTA = 15
export const SHAKE_NEED = 3
export const SHAKE_WINDOW_MS = 800
export const SHAKE_COOLDOWN_MS = 1600

export type ShakeAccel = {
  lastFire: number
  spikes: number[]
  lastX: number
  lastY: number
  lastZ: number
  haveLast: boolean
}

export function emptyShakeAccel(): ShakeAccel {
  return {
    lastFire: 0,
    spikes: [],
    lastX: 0,
    lastY: 0,
    lastZ: 0,
    haveLast: false,
  }
}

export function noteShakeSample(
  prev: ShakeAccel,
  now: number,
  accel: { x: number; y: number; z: number },
  opts?: {
    delta?: number
    need?: number
    windowMs?: number
    cooldownMs?: number
  },
): {
  next: ShakeAccel
  fire: boolean
  strength: number | null
} {
  const deltaNeed = opts?.delta ?? SHAKE_DELTA
  const need = opts?.need ?? SHAKE_NEED
  const windowMs = opts?.windowMs ?? SHAKE_WINDOW_MS
  const cooldownMs = opts?.cooldownMs ?? SHAKE_COOLDOWN_MS
  if (!Number.isFinite(now) || now < 0) {
    return { next: prev, fire: false, strength: null }
  }
  if (
    !Number.isFinite(accel.x) ||
    !Number.isFinite(accel.y) ||
    !Number.isFinite(accel.z)
  ) {
    return { next: prev, fire: false, strength: null }
  }
  if (!prev.haveLast) {
    return {
      next: {
        ...prev,
        haveLast: true,
        lastX: accel.x,
        lastY: accel.y,
        lastZ: accel.z,
      },
      fire: false,
      strength: null,
    }
  }
  const dx = accel.x - prev.lastX
  const dy = accel.y - prev.lastY
  const dz = accel.z - prev.lastZ
  const next: ShakeAccel = {
    ...prev,
    lastX: accel.x,
    lastY: accel.y,
    lastZ: accel.z,
    spikes: prev.spikes.filter((t) => now - t <= windowMs),
  }
  const mag = Math.hypot(dx, dy, dz)
  if (mag < deltaNeed) {
    return { next, fire: false, strength: null }
  }
  next.spikes = [...next.spikes, now]
  const cooling = prev.lastFire > 0 && now - prev.lastFire < cooldownMs
  if (next.spikes.length < need || cooling) {
    return { next, fire: false, strength: null }
  }
  next.spikes = []
  next.lastFire = now
  return { next, fire: true, strength: mag }
}
