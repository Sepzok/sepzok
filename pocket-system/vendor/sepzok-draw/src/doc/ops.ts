import {
  compositeStroke,
  paintStroke,
  smoothStrokePoints,
  type BrushSettings,
  type StrokePoint,
} from './brush.ts'
import { nextId } from './id.ts'
import { rasterizeLayer, rgbaToB64 } from './raster.ts'
import {
  DEFAULT_DOC_SIZE,
  DRAW_FORMAT,
  DRAW_FORMAT_LEFTOVERS,
  DRAW_VERSION,
  MAX_LAYERS,
  MAX_SIZE,
  type DrawDoc,
  type DrawKind,
  type DrawLayer,
  type DrawLevel,
  type DrawShape,
  type DrawSlice,
  type ShapeKind,
} from './types.ts'

export function emptyDoc(input?: {
  name?: string
  width?: number
  height?: number
  kind?: DrawKind
  level?: DrawLevel
}): DrawDoc {
  const width = clampSize(input?.width ?? DEFAULT_DOC_SIZE)
  const height = clampSize(input?.height ?? DEFAULT_DOC_SIZE)
  const layer = emptyLayer('图层 1')
  return {
    format: DRAW_FORMAT,
    version: DRAW_VERSION,
    name: input?.name || '未命名',
    width,
    height,
    background: '#ffffff00',
    palette: ['#1a1a1a', '#f4f1ea', '#c45c26', '#2f6f4e', '#3b6ea5'],
    layers: [layer],
    selectedLayerId: layer.id,
    selectedShapeIds: [],
    slices: [],
    level: input?.level || 'shape',
    kind: input?.kind || 'icon',
  }
}

export function cloneDoc(doc: DrawDoc): DrawDoc {
  return structuredClone(doc)
}

export function clampSize(n: number): number {
  if (!Number.isFinite(n)) throw new Error('尺寸必须是数字')
  const v = Math.round(n)
  if (v < 8 || v > MAX_SIZE) throw new Error(`边长须在 8–${MAX_SIZE}`)
  return v
}

function emptyLayer(name: string): DrawLayer {
  return {
    id: nextId('layer'),
    name,
    visible: true,
    opacity: 1,
    kind: 'shape',
    shapes: [],
  }
}

function requireLayer(doc: DrawDoc, id?: string | null): DrawLayer {
  const layer = doc.layers.find((l) => l.id === (id || doc.selectedLayerId))
  if (!layer) throw new Error('没有选中的图层')
  return layer
}

export function addLayer(doc: DrawDoc, name?: string): DrawDoc {
  if (doc.layers.length >= MAX_LAYERS) throw new Error(`图层不能超过 ${MAX_LAYERS} 层`)
  const layer = emptyLayer(name || `图层 ${doc.layers.length + 1}`)
  return {
    ...doc,
    layers: [...doc.layers, layer],
    selectedLayerId: layer.id,
    selectedShapeIds: [],
  }
}

export function updateLayer(
  doc: DrawDoc,
  id: string,
  patch: Partial<Pick<DrawLayer, 'name' | 'visible' | 'opacity'>>,
): DrawDoc {
  return {
    ...doc,
    layers: doc.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
  }
}

export function deleteLayer(doc: DrawDoc, id: string): DrawDoc {
  if (doc.layers.length <= 1) throw new Error('至少保留一层')
  const layers = doc.layers.filter((l) => l.id !== id)
  return {
    ...doc,
    layers,
    selectedLayerId: layers[layers.length - 1]?.id ?? null,
    selectedShapeIds: [],
  }
}

export function reorderLayer(doc: DrawDoc, id: string, toIndex: number): DrawDoc {
  const from = doc.layers.findIndex((l) => l.id === id)
  if (from < 0) throw new Error('图层不存在')
  const next = [...doc.layers]
  const [row] = next.splice(from, 1)
  const idx = Math.max(0, Math.min(next.length, Math.round(toIndex)))
  next.splice(idx, 0, row)
  return { ...doc, layers: next }
}

export function addShape(
  doc: DrawDoc,
  input: {
    kind: ShapeKind
    x?: number
    y?: number
    w?: number
    h?: number
    fill?: string
    stroke?: string
    layerId?: string
    points?: Array<{ x: number; y: number }>
  },
): DrawDoc {
  const layer = requireLayer(doc, input.layerId)
  const shape: DrawShape = {
    id: nextId('shape'),
    kind: input.kind,
    x: input.x ?? 16,
    y: input.y ?? 16,
    w: input.w ?? Math.round(doc.width * 0.6),
    h: input.h ?? Math.round(doc.height * 0.6),
    fill: input.fill ?? doc.palette[2] ?? '#c45c26',
    stroke: input.stroke,
    points: input.points,
  }
  return {
    ...doc,
    layers: doc.layers.map((l) =>
      l.id === layer.id ? { ...l, kind: 'shape', shapes: [...l.shapes, shape] } : l,
    ),
    selectedLayerId: layer.id,
    selectedShapeIds: [shape.id],
  }
}

export function updateShape(
  doc: DrawDoc,
  id: string,
  patch: Partial<Omit<DrawShape, 'id'>>,
): DrawDoc {
  return {
    ...doc,
    layers: doc.layers.map((l) => ({
      ...l,
      shapes: l.shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    })),
  }
}

export function deleteShapes(doc: DrawDoc, ids: string[]): DrawDoc {
  const drop = new Set(ids)
  return {
    ...doc,
    layers: doc.layers.map((l) => ({
      ...l,
      shapes: l.shapes.filter((s) => !drop.has(s.id)),
    })),
    selectedShapeIds: doc.selectedShapeIds.filter((id) => !drop.has(id)),
  }
}

export function setSelection(
  doc: DrawDoc,
  input: { layerId?: string | null; shapeIds?: string[] },
): DrawDoc {
  return {
    ...doc,
    selectedLayerId: input.layerId === undefined ? doc.selectedLayerId : input.layerId,
    selectedShapeIds: input.shapeIds ?? doc.selectedShapeIds,
  }
}

export function setCanvasSize(doc: DrawDoc, width: number, height: number): DrawDoc {
  return { ...doc, width: clampSize(width), height: clampSize(height) }
}

export function setKind(doc: DrawDoc, kind: DrawKind): DrawDoc {
  return { ...doc, kind }
}

export function setLevel(doc: DrawDoc, level: DrawLevel): DrawDoc {
  return { ...doc, level }
}

export function setName(doc: DrawDoc, name: string): DrawDoc {
  const next = name.trim()
  if (!next) throw new Error('名称不能为空')
  return { ...doc, name: next.slice(0, 48) }
}

export function addSlice(
  doc: DrawDoc,
  input: { name?: string; x: number; y: number; w: number; h: number },
): DrawDoc {
  const slice: DrawSlice = {
    id: nextId('slice'),
    name: input.name || `帧 ${doc.slices.length + 1}`,
    x: Math.round(input.x),
    y: Math.round(input.y),
    w: Math.round(input.w),
    h: Math.round(input.h),
  }
  return { ...doc, slices: [...doc.slices, slice], kind: doc.kind === 'icon' ? 'sheet' : doc.kind }
}

export function fillRegion(doc: DrawDoc, fill: string, layerId?: string): DrawDoc {
  return addShape(doc, {
    kind: 'rect',
    x: 0,
    y: 0,
    w: doc.width,
    h: doc.height,
    fill,
    layerId,
  })
}

export function flattenLayerToRaster(doc: DrawDoc, layerId?: string): DrawDoc {
  const layer = requireLayer(doc, layerId)
  const rgba = rasterizeLayer(doc, layer)
  return {
    ...doc,
    layers: doc.layers.map((l) =>
      l.id === layer.id
        ? { ...l, kind: 'raster' as const, rgbaB64: rgbaToB64(rgba), shapes: [] }
        : l,
    ),
    selectedLayerId: layer.id,
    selectedShapeIds: [],
  }
}

function writeRasterLayer(doc: DrawDoc, layerId: string, rgba: Uint8ClampedArray): DrawDoc {
  return {
    ...doc,
    layers: doc.layers.map((l) =>
      l.id === layerId ? { ...l, kind: 'raster' as const, rgbaB64: rgbaToB64(rgba), shapes: [] } : l,
    ),
    selectedLayerId: layerId,
  }
}

export function commitStrokeOnLayer(
  doc: DrawDoc,
  coverage: Uint8ClampedArray,
  brush: BrushSettings,
  layerId?: string,
): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = requireLayer(flat, layerId || flat.selectedLayerId)
  const rgba = rasterizeLayer(flat, layer)
  compositeStroke(rgba, coverage, brush.opacity ?? 1, { erase: brush.erase })
  return writeRasterLayer(flat, layer.id, rgba)
}

export function writeLayerRgba(
  doc: DrawDoc,
  rgba: Uint8ClampedArray,
  layerId?: string,
): DrawDoc {
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = requireLayer(flat, layerId || flat.selectedLayerId)
  return writeRasterLayer(flat, layer.id, rgba)
}

export function paintStrokeOnLayer(
  doc: DrawDoc,
  points: StrokePoint[],
  brush: BrushSettings,
  layerId?: string,
): DrawDoc {
  if (!points.length) return doc
  const pts = smoothStrokePoints(points, brush.smoothing ?? 0)
  const flat = flattenLayerToRaster(doc, layerId)
  const layer = requireLayer(flat, layerId || flat.selectedLayerId)
  const rgba = rasterizeLayer(flat, layer)
  if ((brush.wet ?? 0) > 0 || (brush.pickup ?? 0) > 0) {
    paintStroke(rgba, flat.width, flat.height, pts, {
      ...brush,
      erase: false,
      flow: (brush.flow ?? 1) * (brush.opacity ?? 1),
    })
    return writeRasterLayer(flat, layer.id, rgba)
  }
  const coverage = new Uint8ClampedArray(flat.width * flat.height * 4)
  paintStroke(coverage, flat.width, flat.height, pts, { ...brush, erase: false })
  return commitStrokeOnLayer(flat, coverage, brush, layer.id)
}

export function setRasterLayer(
  doc: DrawDoc,
  rgbaB64: string,
  opts?: { layerId?: string; name?: string },
): DrawDoc {
  const existing = opts?.layerId ? doc.layers.find((l) => l.id === opts.layerId) : null
  if (existing) {
    return {
      ...doc,
      layers: doc.layers.map((l) =>
        l.id === existing.id ? { ...l, kind: 'raster' as const, rgbaB64, shapes: [] } : l,
      ),
      selectedLayerId: existing.id,
    }
  }
  if (doc.layers.length >= MAX_LAYERS) throw new Error(`图层不能超过 ${MAX_LAYERS} 层`)
  const layer: DrawLayer = {
    id: nextId('layer'),
    name: opts?.name || '生成',
    visible: true,
    opacity: 1,
    kind: 'raster',
    shapes: [],
    rgbaB64,
  }
  return {
    ...doc,
    layers: [...doc.layers, layer],
    selectedLayerId: layer.id,
    selectedShapeIds: [],
    level: 'paint',
  }
}

export function snapshotForAgent(doc: DrawDoc) {
  return {
    name: doc.name,
    width: doc.width,
    height: doc.height,
    kind: doc.kind,
    level: doc.level,
    selectedLayerId: doc.selectedLayerId,
    layers: doc.layers.map((l) => ({
      id: l.id,
      name: l.name,
      visible: l.visible,
      kind: l.kind,
      shapeCount: l.shapes.length,
      shapes: l.shapes.map((s) => ({
        id: s.id,
        kind: s.kind,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
        fill: s.fill,
      })),
    })),
    slices: doc.slices,
    palette: doc.palette,
    subject: doc.subject
      ? { parts: doc.subject.parts, adjust: doc.subject.adjust, form: doc.subject.form }
      : undefined,
  }
}

export function parseDrawDoc(raw: unknown): DrawDoc {
  if (!raw || typeof raw !== 'object') throw new Error('不是画素材文件')
  const rec = raw as DrawDoc
  const formats: readonly string[] = [DRAW_FORMAT, ...DRAW_FORMAT_LEFTOVERS]
  if (!formats.includes(rec.format)) throw new Error('不是画素材文档')
  if (rec.version !== DRAW_VERSION) throw new Error('画素材版本不支持')
  clampSize(rec.width)
  clampSize(rec.height)
  if (!Array.isArray(rec.layers) || !rec.layers.length) throw new Error('文档没有图层')
  if (rec.layers.length > MAX_LAYERS) throw new Error(`图层不能超过 ${MAX_LAYERS} 层`)
  return rec
}
