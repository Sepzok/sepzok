/**
 * Repair shots: keep enough pixels for this phone, instead of always
 * crushing the long edge to the feedback 720 cap.
 */

export type PixelSize = { width: number; height: number }

/** Same floor as feedback; we do not upscale smaller shots. */
export const REPAIR_IMAGE_MIN_EDGE = 720
/** Pack-safe long-edge cap (repair budget is 1.5MB). */
export const REPAIR_IMAGE_MAX_EDGE = 1280
/** Shot long-edge vs the size we would keep for this phone. */
export const REPAIR_SCREENSHOT_ENOUGH_RATIO = 0.85

export function longEdge(size: PixelSize): number {
  return Math.max(1, Math.floor(size.width), Math.floor(size.height))
}

export function readDevicePixelSize(
  win?: {
    innerWidth?: number
    innerHeight?: number
    devicePixelRatio?: number
    screen?: { width?: number; height?: number }
  } | null,
): PixelSize {
  const view = win ?? (typeof window === 'undefined' ? null : window)
  const dpr = Math.max(1, Number(view?.devicePixelRatio) || 1)
  const cssW = Math.max(
    1,
    Number(view?.innerWidth) || Number(view?.screen?.width) || 390,
  )
  const cssH = Math.max(
    1,
    Number(view?.innerHeight) || Number(view?.screen?.height) || 844,
  )
  return {
    width: Math.round(cssW * dpr),
    height: Math.round(cssH * dpr),
  }
}

/**
 * Long-edge cap for this phone. Uses 2/3 of the device long edge so 12–14px
 * UI text stays readable, then clamps to the pack-safe range.
 * When `image` is set, never asks for more pixels than the shot already has.
 */
export function repairImageMaxEdge(input: {
  device: PixelSize
  image?: PixelSize
}): number {
  const deviceLong = longEdge(input.device)
  const enough = Math.round((deviceLong * 2) / 3)
  const wanted = Math.min(
    REPAIR_IMAGE_MAX_EDGE,
    Math.max(REPAIR_IMAGE_MIN_EDGE, enough),
  )
  if (!input.image) return wanted
  return Math.max(1, Math.min(wanted, longEdge(input.image)))
}

export function isRepairScreenshotEnough(input: {
  device: PixelSize
  image: PixelSize
}): boolean {
  const needed = repairImageMaxEdge({ device: input.device })
  return longEdge(input.image) >= Math.round(needed * REPAIR_SCREENSHOT_ENOUGH_RATIO)
}

/** DOM capture canvas: CSS × DPR, then the same long-edge cap as repair shots. */
export function captureDomPixelSize(
  win?: {
    innerWidth?: number
    innerHeight?: number
    devicePixelRatio?: number
    screen?: { width?: number; height?: number }
  } | null,
): PixelSize {
  const device = readDevicePixelSize(win)
  const maxEdge = repairImageMaxEdge({ device })
  const long = longEdge(device)
  if (long <= maxEdge) return device
  const scale = maxEdge / long
  return {
    width: Math.max(1, Math.round(device.width * scale)),
    height: Math.max(1, Math.round(device.height * scale)),
  }
}
