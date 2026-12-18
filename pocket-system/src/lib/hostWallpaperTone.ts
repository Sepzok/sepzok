/** Wallpaper luminance → launcher ink. Same 0.45 cut as statusBarTheme. */

export type HostWallpaperTone = 'light' | 'dark'

/** Average relative luminance below this is a dark wallpaper. */
export const HOST_WALLPAPER_TONE_DARK_MAX = 0.45

/** Ink on a light wallpaper. */
export const LAUNCHER_ON_LIGHT_INK = '#0f172a'

/** Ink on a dark wallpaper. */
export const LAUNCHER_ON_DARK_INK = '#f8fafc'

const SAMPLE_EDGE = 32

function srgbChannelLuminance(channel: number): number {
  const c = channel / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function pixelLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * srgbChannelLuminance(r) +
    0.7152 * srgbChannelLuminance(g) +
    0.0722 * srgbChannelLuminance(b)
  )
}

export function readHostWallpaperTone(): HostWallpaperTone {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.dataset.hostWallpaperTone === 'dark'
    ? 'dark'
    : 'light'
}

/** Pure classifier for RGBA bytes (4 channels per pixel). Empty / all-alpha → light. */
export function toneFromRgbaBytes(pixels: ArrayLike<number>): HostWallpaperTone {
  const len = pixels.length
  if (len < 4 || len % 4 !== 0) return 'light'
  let sum = 0
  let count = 0
  for (let i = 0; i < len; i += 4) {
    const a = pixels[i + 3] ?? 0
    if (a < 8) continue
    sum += pixelLuminance(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0)
    count += 1
  }
  if (count < 1) return 'light'
  return sum / count < HOST_WALLPAPER_TONE_DARK_MAX ? 'dark' : 'light'
}

export async function sampleHostWallpaperTone(
  blob: Blob,
): Promise<HostWallpaperTone> {
  if (!(blob instanceof Blob) || blob.size === 0) return 'light'
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return 'light'
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(blob)
  } catch {
    return 'light'
  }
  try {
    if (bitmap.width < 1 || bitmap.height < 1) return 'light'
    const canvas = document.createElement('canvas')
    canvas.width = SAMPLE_EDGE
    canvas.height = SAMPLE_EDGE
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return 'light'
    ctx.drawImage(bitmap, 0, 0, SAMPLE_EDGE, SAMPLE_EDGE)
    return toneFromRgbaBytes(ctx.getImageData(0, 0, SAMPLE_EDGE, SAMPLE_EDGE).data)
  } catch {
    return 'light'
  } finally {
    bitmap.close()
  }
}
