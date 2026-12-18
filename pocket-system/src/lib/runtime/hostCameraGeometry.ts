/** Shared camera math: edge clamp, cover mapping, one-in-flight drop. */

export const DETECT_MAX_EDGE = 320
export const SCAN_MAX_EDGE = 640
export const CAMERA_DEFAULT_MAX_EDGE = 480
export const CAMERA_MIN_MAX_EDGE = 160
export const CAMERA_MAX_MAX_EDGE = 720

export type NormBox = {
  x: number
  y: number
  w: number
  h: number
}

export type CameraFacing = 'user' | 'environment'

export function clampCameraMaxEdge(edge: unknown, fallback = CAMERA_DEFAULT_MAX_EDGE): number {
  const n = typeof edge === 'number' && Number.isFinite(edge) ? Math.round(edge) : fallback
  return Math.min(CAMERA_MAX_MAX_EDGE, Math.max(CAMERA_MIN_MAX_EDGE, n))
}

export function normalizeFacing(value: unknown, fallback: CameraFacing): CameraFacing {
  return value === 'user' || value === 'environment' ? value : fallback
}

export function scaleSizeToMaxEdge(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const long = Math.max(w, h)
  if (long <= maxEdge) return { width: w, height: h }
  const scale = maxEdge / long
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  }
}

/**
 * object-fit:cover visible window in full-frame 0–1.
 * Extra crop sits equally on the overflowing axis.
 */
export function coverCropInFrame(
  videoW: number,
  videoH: number,
  wrapW: number,
  wrapH: number,
): NormBox {
  const vw = Math.max(1, videoW)
  const vh = Math.max(1, videoH)
  const ww = Math.max(1, wrapW)
  const wh = Math.max(1, wrapH)
  const videoRatio = vw / vh
  const wrapRatio = ww / wh
  if (videoRatio > wrapRatio) {
    const visibleW = vh * wrapRatio
    const x = (vw - visibleW) / 2 / vw
    return { x, y: 0, w: visibleW / vw, h: 1 }
  }
  const visibleH = vw / wrapRatio
  const y = (vh - visibleH) / 2 / vh
  return { x: 0, y, w: 1, h: visibleH / vh }
}

/** Full-frame 0–1 box → cover-visible 0–1 (overlay DOM). */
export function mapFrameBoxToCover(
  box: NormBox,
  videoW: number,
  videoH: number,
  wrapW: number,
  wrapH: number,
): NormBox {
  const crop = coverCropInFrame(videoW, videoH, wrapW, wrapH)
  return {
    x: (box.x - crop.x) / crop.w,
    y: (box.y - crop.y) / crop.h,
    w: box.w / crop.w,
    h: box.h / crop.h,
  }
}

export function clampNormBox(box: NormBox): NormBox {
  const x = Math.min(1, Math.max(0, box.x))
  const y = Math.min(1, Math.max(0, box.y))
  return {
    x,
    y,
    w: Math.min(1 - x, Math.max(0, box.w)),
    h: Math.min(1 - y, Math.max(0, box.h)),
  }
}

export class InferBusyGate {
  busy = false

  tryBegin(): boolean {
    if (this.busy) return false
    this.busy = true
    return true
  }

  end(): void {
    this.busy = false
  }
}
