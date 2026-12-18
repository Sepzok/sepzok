import type { AppIcon } from '../../types'
import type { AppIconGlyphLook } from './catalog.ts'
import { renderAppIconSvg } from './catalog.ts'
import { ensureIconPaths } from './iconCache.ts'
import type {
  IconRasterRequest,
  IconRasterResponse,
} from './raster.worker.ts'

/**
 * Raster catalog icon to PNG base64 (no data: prefix) for list cache and
 * Android shortcuts. Uses a Worker OffscreenCanvas when available, otherwise
 * the same createImageBitmap + toBlob path on the main thread.
 * Returns null when canvas/Image unavailable or draw fails (never invents a substitute).
 */
export async function renderAppIconPngBase64(
  icon: AppIcon,
  size = 192,
  look?: AppIconGlyphLook,
): Promise<string | null> {
  try {
    await ensureIconPaths(icon.id)
    const svg = renderAppIconSvg(icon, {
      forRaster: true,
      size,
      look,
    })
    return await rasterSvgToPngBase64(svg, size)
  } catch {
    return null
  }
}

export async function rasterSvgToPngBase64(
  svg: string,
  size: number,
): Promise<string | null> {
  const fromWorker = await rasterSvgOnWorker(svg, size)
  if (fromWorker) return fromWorker
  return rasterSvgOnMain(svg, size)
}

function hexOr(raw: string, fallback: string): string {
  const hex = raw.trim()
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback
}

export async function renderLetterIconPngBase64(
  name: string,
  size: number,
  background = '',
  color = '',
): Promise<string | null> {
  const glyph = [...String(name || '').trim()][0] || '应'
  const bg = hexOr(background, '#2f6f4e')
  const fg = hexOr(color, '#ffffff')
  const inset = (size * 0.06).toFixed(2)
  const radius = (size * 0.22).toFixed(2)
  const font = (size * 0.42).toFixed(2)
  const escaped = glyph
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<rect x="${inset}" y="${inset}" width="${size - Number(inset) * 2}" height="${size - Number(inset) * 2}" rx="${radius}" fill="${bg}"/>` +
    `<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${fg}" font-size="${font}" font-family="sans-serif">${escaped}</text>` +
    `</svg>`
  return rasterSvgToPngBase64(svg, size)
}

type Pending = {
  resolve: (value: IconRasterResponse) => void
  reject: (err: Error) => void
}

let worker: Worker | null = null
let workerFailed = false
let nextId = 1
const pending = new Map<number, Pending>()

function canUseRasterWorker(): boolean {
  return (
    !workerFailed &&
    typeof window !== 'undefined' &&
    typeof Worker === 'function'
  )
}

function rejectAll(err: Error): void {
  for (const item of pending.values()) item.reject(err)
  pending.clear()
}

function ensureWorker(): Worker | null {
  if (!canUseRasterWorker()) return null
  if (worker) return worker
  try {
    const next = new Worker(new URL('./raster.worker.ts', import.meta.url), {
      type: 'module',
    })
    next.onmessage = (ev: MessageEvent<IconRasterResponse>) => {
      const msg = ev.data
      const item = pending.get(msg.id)
      if (!item) return
      pending.delete(msg.id)
      item.resolve(msg)
    }
    next.onerror = () => {
      workerFailed = true
      rejectAll(new Error('icon raster worker failed'))
      try {
        next.terminate()
      } catch {
        /* ignore */
      }
      worker = null
    }
    worker = next
    return next
  } catch {
    workerFailed = true
    return null
  }
}

async function rasterSvgOnWorker(
  svg: string,
  size: number,
): Promise<string | null> {
  const w = ensureWorker()
  if (!w) return null
  const id = nextId++
  const payload: IconRasterRequest = { id, svg, size }
  try {
    const msg = await new Promise<IconRasterResponse>((resolve, reject) => {
      pending.set(id, { resolve, reject })
      w.postMessage(payload)
    })
    if ('png' in msg && msg.png) return msg.png
    return null
  } catch {
    return null
  }
}

function blobToPngBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const raw = String(reader.result || '')
      const comma = raw.indexOf(',')
      resolve(comma >= 0 ? raw.slice(comma + 1) : raw)
    }
    reader.onerror = () => reject(reader.error ?? new Error('png read failed'))
    reader.readAsDataURL(blob)
  })
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png')
  })
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('icon image load failed'))
    img.src = src
  })
}

async function rasterSvgOnMain(
  svg: string,
  size: number,
): Promise<string | null> {
  if (typeof document === 'undefined') return null
  try {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.clearRect(0, 0, size, size)
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob)
        ctx.drawImage(bitmap, 0, 0, size, size)
        bitmap.close()
      } catch {
        const url = URL.createObjectURL(blob)
        try {
          const img = await loadImage(url)
          ctx.drawImage(img, 0, 0, size, size)
        } finally {
          URL.revokeObjectURL(url)
        }
      }
    } else {
      const url = URL.createObjectURL(blob)
      try {
        const img = await loadImage(url)
        ctx.drawImage(img, 0, 0, size, size)
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    const out = await canvasToPngBlob(canvas)
    if (!out) return null
    const b64 = await blobToPngBase64(out)
    return b64 || null
  } catch {
    return null
  }
}
