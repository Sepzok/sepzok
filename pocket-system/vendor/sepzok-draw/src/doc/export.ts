import { encodePngRgba, pngDataUrl } from './png.ts'
import { exportPngBase64, exportPngBytes, rasterizeRgba } from './raster.ts'
import { scaleRgba } from './sample.ts'
import type { DrawDoc, DrawSlice } from './types.ts'

export function cropRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  slice: DrawSlice,
): { width: number; height: number; rgba: Uint8ClampedArray } {
  const x = Math.max(0, Math.floor(slice.x))
  const y = Math.max(0, Math.floor(slice.y))
  const w = Math.max(1, Math.min(width - x, Math.floor(slice.w)))
  const h = Math.max(1, Math.min(height - y, Math.floor(slice.h)))
  const out = new Uint8ClampedArray(w * h * 4)
  for (let py = 0; py < h; py += 1) {
    const srcRow = ((y + py) * width + x) * 4
    out.set(src.subarray(srcRow, srcRow + w * 4), py * w * 4)
  }
  return { width: w, height: h, rgba: out }
}

export function exportSheet(doc: DrawDoc): { pngBase64: string; frames: DrawSlice[] } {
  const frames =
    doc.slices.length > 0
      ? doc.slices
      : [{ id: 'full', name: '全图', x: 0, y: 0, w: doc.width, h: doc.height }]
  return { pngBase64: exportPngBase64(doc), frames }
}

export function exportActorParts(
  doc: DrawDoc,
): Array<{ name: string; pngBase64: string }> {
  const parts: Array<{ name: string; pngBase64: string }> = []
  for (const layer of doc.layers) {
    if (!layer.visible) continue
    const solo: DrawDoc = {
      ...doc,
      background: '#00000000',
      layers: [{ ...layer, visible: true }],
    }
    parts.push({ name: layer.name || layer.id, pngBase64: exportPngBase64(solo) })
  }
  if (!parts.length) throw new Error('没有可导出的图层')
  return parts
}

export function serializeDoc(doc: DrawDoc): string {
  return JSON.stringify(doc, null, 2)
}

export function exportPreviewDataUrl(doc: DrawDoc, maxEdge = 384): string {
  const src = rasterizeRgba(doc)
  const scaled = scaleRgba(src, doc.width, doc.height, maxEdge)
  return pngDataUrl(encodePngRgba(scaled.width, scaled.height, new Uint8Array(scaled.rgba)))
}

export { exportPngBase64, exportPngBytes, exportPngDataUrl, rasterizeRgba } from './raster.ts'
export { encodePngRgba, pngDataUrl }
