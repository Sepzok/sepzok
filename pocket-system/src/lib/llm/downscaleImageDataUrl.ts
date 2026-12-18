/**
 * Shrink large image data URLs before LLM egress (gateway / Sepzok proxy).
 * Phone-album originals often approach the 4MB client cap; base64 JSON then
 * trips CloudBase / upstream limits and surfaces as soft "network" errors.
 */

import { estimateDataUrlBytes } from './messageContent.ts'

export const LLM_IMAGE_DOWNSCALE_MAX_EDGE = 1536
/** Skip encode when decoded payload is already under this size. */
export const LLM_IMAGE_DOWNSCALE_SKIP_BYTES = 400 * 1024
export const LLM_IMAGE_JPEG_QUALITY = 0.82

export type DownscaleImageOptions = {
  maxEdge?: number
  skipBelowBytes?: number
  jpegQuality?: number
  /** Test inject: natural pixel size. */
  probeSize?: (dataUrl: string) => Promise<{ width: number; height: number }>
  /** Test inject: encode at target size → data URL. */
  encode?: (args: {
    dataUrl: string
    width: number
    height: number
    jpegQuality: number
  }) => Promise<string>
}

export function downscaleTargetSize(
  width: number,
  height: number,
  maxEdge = LLM_IMAGE_DOWNSCALE_MAX_EDGE,
): { width: number; height: number } {
  const w = Math.max(1, Math.floor(width))
  const h = Math.max(1, Math.floor(height))
  const long = Math.max(w, h)
  if (long <= maxEdge) return { width: w, height: h }
  const scale = maxEdge / long
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片加载失败，无法压缩'))
    img.src = src
  })
}

async function defaultProbeSize(
  dataUrl: string,
): Promise<{ width: number; height: number }> {
  const img = await loadImageElement(dataUrl)
  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
  }
}

async function defaultEncode(args: {
  dataUrl: string
  width: number
  height: number
  jpegQuality: number
}): Promise<string> {
  const img = await loadImageElement(args.dataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = args.width
  canvas.height = args.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return args.dataUrl
  ctx.drawImage(img, 0, 0, args.width, args.height)
  return canvas.toDataURL('image/jpeg', args.jpegQuality)
}

/**
 * Return a JPEG data URL when the input is large or oversized on the long edge.
 * Small inputs and environments without canvas are returned unchanged.
 */
export async function downscaleImageDataUrl(
  dataUrl: string,
  options: DownscaleImageOptions = {},
): Promise<string> {
  const trimmed = dataUrl.trim()
  if (!trimmed.startsWith('data:image/')) return trimmed

  const skipBelow = options.skipBelowBytes ?? LLM_IMAGE_DOWNSCALE_SKIP_BYTES
  const maxEdge = options.maxEdge ?? LLM_IMAGE_DOWNSCALE_MAX_EDGE
  const jpegQuality = options.jpegQuality ?? LLM_IMAGE_JPEG_QUALITY
  const bytes = estimateDataUrlBytes(trimmed)

  const hasDom = typeof document !== 'undefined' && typeof Image !== 'undefined'
  const probeSize = options.probeSize
  const encode = options.encode
  if (!probeSize && !encode && !hasDom) {
    return trimmed
  }

  try {
    const size = await (probeSize ?? defaultProbeSize)(trimmed)
    const target = downscaleTargetSize(size.width, size.height, maxEdge)
    const needsResize =
      target.width !== size.width || target.height !== size.height
    if (!needsResize && bytes <= skipBelow) return trimmed

    const out = await (encode ?? defaultEncode)({
      dataUrl: trimmed,
      width: target.width,
      height: target.height,
      jpegQuality,
    })
    if (!out.startsWith('data:image/')) return trimmed
    // Keep original if encode somehow grew and we did not need a resize.
    if (!needsResize && estimateDataUrlBytes(out) >= bytes) return trimmed
    return out
  } catch {
    return trimmed
  }
}
