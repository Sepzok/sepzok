/** User-chosen cover crop for host wallpaper (pinch / pan → source rect). */

export const WALLPAPER_CROP_MAX_EDGE = 1440

export type WallpaperCoverCrop = {
  sx: number
  sy: number
  sw: number
  sh: number
}

export type WallpaperCoverTransform = {
  scale: number
  panX: number
  panY: number
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n))
}

export function isWallpaperCoverCrop(value: unknown): value is WallpaperCoverCrop {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const row = value as { sx?: unknown; sy?: unknown; sw?: unknown; sh?: unknown }
  const sx = row.sx
  const sy = row.sy
  const sw = row.sw
  const sh = row.sh
  if ([sx, sy, sw, sh].some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
    return false
  }
  return (sw as number) >= 8 && (sh as number) >= 8 && (sx as number) >= 0 && (sy as number) >= 0
}

export function wallpaperCoverScale(
  imageWidth: number,
  imageHeight: number,
  viewWidth: number,
  viewHeight: number,
): number {
  if (imageWidth < 1 || imageHeight < 1 || viewWidth < 1 || viewHeight < 1) {
    return 1
  }
  return Math.max(viewWidth / imageWidth, viewHeight / imageHeight)
}

export function clampWallpaperCoverScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1
  return Math.max(1, scale)
}

function displaySize(input: {
  imageWidth: number
  imageHeight: number
  viewWidth: number
  viewHeight: number
  scale: number
}): { userScale: number; dispW: number; dispH: number } {
  const userScale =
    wallpaperCoverScale(
      input.imageWidth,
      input.imageHeight,
      input.viewWidth,
      input.viewHeight,
    ) * clampWallpaperCoverScale(input.scale)
  return {
    userScale,
    dispW: input.imageWidth * userScale,
    dispH: input.imageHeight * userScale,
  }
}

export function clampWallpaperCoverPan(input: {
  imageWidth: number
  imageHeight: number
  viewWidth: number
  viewHeight: number
  scale: number
  panX: number
  panY: number
}): WallpaperCoverTransform {
  const scale = clampWallpaperCoverScale(input.scale)
  const { dispW, dispH } = displaySize({ ...input, scale })
  const minX = Math.min(0, input.viewWidth - dispW)
  const minY = Math.min(0, input.viewHeight - dispH)
  const originX = (input.viewWidth - dispW) / 2
  const originY = (input.viewHeight - dispH) / 2
  const ox = clamp(originX + input.panX, minX, 0)
  const oy = clamp(originY + input.panY, minY, 0)
  return { scale, panX: ox - originX, panY: oy - originY }
}

export function wallpaperCoverCropRect(input: {
  imageWidth: number
  imageHeight: number
  viewWidth: number
  viewHeight: number
  scale: number
  panX: number
  panY: number
}): WallpaperCoverCrop | null {
  if (
    input.imageWidth < 8 ||
    input.imageHeight < 8 ||
    input.viewWidth < 8 ||
    input.viewHeight < 8
  ) {
    return null
  }
  const t = clampWallpaperCoverPan(input)
  const { userScale, dispW, dispH } = displaySize({ ...input, scale: t.scale })
  const ox = (input.viewWidth - dispW) / 2 + t.panX
  const oy = (input.viewHeight - dispH) / 2 + t.panY
  let sx = -ox / userScale
  let sy = -oy / userScale
  let sw = input.viewWidth / userScale
  let sh = input.viewHeight / userScale
  if (sx < 0) {
    sw += sx
    sx = 0
  }
  if (sy < 0) {
    sh += sy
    sy = 0
  }
  if (sx + sw > input.imageWidth) sw = input.imageWidth - sx
  if (sy + sh > input.imageHeight) sh = input.imageHeight - sy
  if (sw < 8 || sh < 8) return null
  return { sx, sy, sw, sh }
}

export function wallpaperCoverFromRect(input: {
  imageWidth: number
  imageHeight: number
  viewWidth: number
  viewHeight: number
  crop: WallpaperCoverCrop
}): WallpaperCoverTransform {
  const cover = wallpaperCoverScale(
    input.imageWidth,
    input.imageHeight,
    input.viewWidth,
    input.viewHeight,
  )
  const userScale = input.viewWidth / input.crop.sw
  const scale = clampWallpaperCoverScale(cover > 0 ? userScale / cover : 1)
  const applied = cover * scale
  const dispW = input.imageWidth * applied
  const dispH = input.imageHeight * applied
  const ox = -input.crop.sx * applied
  const oy = -input.crop.sy * applied
  return clampWallpaperCoverPan({
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    viewWidth: input.viewWidth,
    viewHeight: input.viewHeight,
    scale,
    panX: ox - (input.viewWidth - dispW) / 2,
    panY: oy - (input.viewHeight - dispH) / 2,
  })
}

export function wallpaperCoverZoomAt(input: {
  imageWidth: number
  imageHeight: number
  viewWidth: number
  viewHeight: number
  scale: number
  panX: number
  panY: number
  nextScale: number
  originX: number
  originY: number
}): WallpaperCoverTransform {
  const cur = clampWallpaperCoverPan(input)
  const s0 =
    wallpaperCoverScale(
      input.imageWidth,
      input.imageHeight,
      input.viewWidth,
      input.viewHeight,
    ) * cur.scale
  const next = clampWallpaperCoverPan({ ...input, scale: input.nextScale, panX: 0, panY: 0 })
  const s1 =
    wallpaperCoverScale(
      input.imageWidth,
      input.imageHeight,
      input.viewWidth,
      input.viewHeight,
    ) * next.scale
  const dispW0 = input.imageWidth * s0
  const dispH0 = input.imageHeight * s0
  const ox0 = (input.viewWidth - dispW0) / 2 + cur.panX
  const oy0 = (input.viewHeight - dispH0) / 2 + cur.panY
  const imgX = (input.originX - ox0) / s0
  const imgY = (input.originY - oy0) / s0
  const ox1 = input.originX - imgX * s1
  const oy1 = input.originY - imgY * s1
  const dispW1 = input.imageWidth * s1
  const dispH1 = input.imageHeight * s1
  return clampWallpaperCoverPan({
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    viewWidth: input.viewWidth,
    viewHeight: input.viewHeight,
    scale: next.scale,
    panX: ox1 - (input.viewWidth - dispW1) / 2,
    panY: oy1 - (input.viewHeight - dispH1) / 2,
  })
}

export async function rasterizeWallpaperCrop(
  blob: Blob,
  crop: WallpaperCoverCrop,
): Promise<Blob> {
  if (!(blob instanceof Blob) || blob.size === 0) return blob
  if (!isWallpaperCoverCrop(crop)) return blob
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return blob
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(blob)
  } catch {
    return blob
  }
  try {
    if (crop.sx + crop.sw > bitmap.width + 1 || crop.sy + crop.sh > bitmap.height + 1) {
      return blob
    }
    const long = Math.max(crop.sw, crop.sh)
    const outScale = long > WALLPAPER_CROP_MAX_EDGE ? WALLPAPER_CROP_MAX_EDGE / long : 1
    const dw = Math.max(8, Math.round(crop.sw * outScale))
    const dh = Math.max(8, Math.round(crop.sh * outScale))
    const canvas = document.createElement('canvas')
    canvas.width = dw
    canvas.height = dh
    const ctx = canvas.getContext('2d')
    if (!ctx) return blob
    ctx.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, dw, dh)
    const preferred =
      blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg'
    const encode = (type: string) =>
      new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, type, 0.92)
      })
    return (await encode(preferred)) ?? (await encode('image/jpeg')) ?? blob
  } finally {
    bitmap.close()
  }
}
