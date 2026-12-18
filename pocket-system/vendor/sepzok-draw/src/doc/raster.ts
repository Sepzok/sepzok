import { base64ToBytes, bytesToBase64, encodePngRgba, pngDataUrl } from './png.ts'
import type { DrawDoc, DrawLayer, DrawShape } from './types.ts'

export function parseColor(input: string): [number, number, number, number] {
  const s = input.trim().toLowerCase()
  if (s === 'transparent' || s === '#ffffff00') return [0, 0, 0, 0]
  const hex = s.replace('#', '')
  if (hex.length === 8) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      parseInt(hex.slice(6, 8), 16),
    ]
  }
  if (hex.length === 6) {
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      255,
    ]
  }
  if (hex.length === 3) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
      255,
    ]
  }
  return [196, 92, 38, 255]
}

export function blend(dst: Uint8ClampedArray, i: number, r: number, g: number, b: number, a: number) {
  if (a <= 0) return
  const da = dst[i + 3]! / 255
  const na = a / 255
  const outA = na + da * (1 - na)
  if (outA <= 0) {
    dst[i] = 0
    dst[i + 1] = 0
    dst[i + 2] = 0
    dst[i + 3] = 0
    return
  }
  dst[i] = Math.round((r * na + dst[i]! * da * (1 - na)) / outA)
  dst[i + 1] = Math.round((g * na + dst[i + 1]! * da * (1 - na)) / outA)
  dst[i + 2] = Math.round((b * na + dst[i + 2]! * da * (1 - na)) / outA)
  dst[i + 3] = Math.round(outA * 255)
}

export function erase(dst: Uint8ClampedArray, i: number, a: number) {
  if (a <= 0) return
  const keep = 1 - a / 255
  dst[i + 3] = Math.round(dst[i + 3]! * keep)
  if (dst[i + 3]! === 0) {
    dst[i] = 0
    dst[i + 1] = 0
    dst[i + 2] = 0
  }
}

function fillRect(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: [number, number, number, number],
) {
  const x0 = Math.max(0, Math.floor(x))
  const y0 = Math.max(0, Math.floor(y))
  const x1 = Math.min(width, Math.ceil(x + w))
  const y1 = Math.min(height, Math.ceil(y + h))
  const [r, g, b, a] = color
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      blend(buf, (py * width + px) * 4, r, g, b, a)
    }
  }
}

function fillEllipse(
  buf: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: [number, number, number, number],
) {
  const cx = x + w / 2
  const cy = y + h / 2
  const rx = Math.max(0.5, w / 2)
  const ry = Math.max(0.5, h / 2)
  const x0 = Math.max(0, Math.floor(x))
  const y0 = Math.max(0, Math.floor(y))
  const x1 = Math.min(width, Math.ceil(x + w))
  const y1 = Math.min(height, Math.ceil(y + h))
  const [r, g, b, a] = color
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const dx = (px + 0.5 - cx) / rx
      const dy = (py + 0.5 - cy) / ry
      if (dx * dx + dy * dy <= 1) blend(buf, (py * width + px) * 4, r, g, b, a)
    }
  }
}

function drawShape(buf: Uint8ClampedArray, doc: DrawDoc, shape: DrawShape) {
  const color = parseColor(shape.fill)
  if (shape.kind === 'ellipse') {
    fillEllipse(buf, doc.width, doc.height, shape.x, shape.y, shape.w, shape.h, color)
    return
  }
  fillRect(buf, doc.width, doc.height, shape.x, shape.y, shape.w, shape.h, color)
}

function blitRgba(buf: Uint8ClampedArray, src: Uint8Array | Uint8ClampedArray) {
  const n = Math.min(buf.length, src.length)
  for (let i = 0; i < n; i += 4) {
    blend(buf, i, src[i]!, src[i + 1]!, src[i + 2]!, src[i + 3]!)
  }
}

function blitRaster(buf: Uint8ClampedArray, doc: DrawDoc, layer: DrawLayer) {
  if (!layer.rgbaB64) return
  blitRgba(buf, base64ToBytes(layer.rgbaB64))
  void doc
}

export function rasterizeLayer(doc: DrawDoc, layer: DrawLayer): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(doc.width * doc.height * 4)
  if (layer.kind === 'raster') blitRaster(buf, doc, layer)
  for (const shape of layer.shapes) drawShape(buf, doc, shape)
  return buf
}

export function rasterizeRgba(doc: DrawDoc): Uint8ClampedArray {
  return rasterizeRgbaWithLayer(doc)
}

export function rasterizeRgbaWithLayer(
  doc: DrawDoc,
  override?: { layerId: string; rgba: Uint8ClampedArray },
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(doc.width * doc.height * 4)
  const bg = parseColor(doc.background)
  if (bg[3] > 0) fillRect(buf, doc.width, doc.height, 0, 0, doc.width, doc.height, bg)
  for (const layer of doc.layers) {
    if (override && layer.id === override.layerId) {
      blitRgba(buf, override.rgba)
      continue
    }
    if (!layer.visible) continue
    if (layer.kind === 'raster') blitRaster(buf, doc, layer)
    for (const shape of layer.shapes) drawShape(buf, doc, shape)
  }
  return buf
}

export function exportPngBytes(doc: DrawDoc): Uint8Array {
  return encodePngRgba(doc.width, doc.height, rasterizeRgba(doc))
}

export function exportPngDataUrl(doc: DrawDoc): string {
  return pngDataUrl(exportPngBytes(doc))
}

export function exportPngBase64(doc: DrawDoc): string {
  return bytesToBase64(exportPngBytes(doc))
}

export function rgbaToB64(rgba: Uint8Array | Uint8ClampedArray | number[]): string {
  return bytesToBase64(rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba))
}
