import { useEffect, useRef } from 'react'
import {
  compositeStroke,
  createStrokePaintState,
  nextSmoothedPoint,
  normalizePressure,
  paintStroke,
  type BrushSettings,
  type StrokePaintState,
  type StrokePoint,
} from '../doc/brush.ts'
import { addShape, commitStrokeOnLayer, fillRegion, updateShape, writeLayerRgba } from '../doc/ops.ts'
import { rasterizeLayer, rasterizeRgba, rasterizeRgbaWithLayer } from '../doc/raster.ts'
import type { DrawDoc } from '../doc/types.ts'

export type DrawTool = 'brush' | 'eraser' | 'fill' | 'select' | 'rect' | 'ellipse'

export function CanvasView({
  doc,
  tool,
  color,
  brush,
  onDoc,
}: {
  doc: DrawDoc
  tool: DrawTool
  color: string
  brush: BrushSettings
  onDoc: (doc: DrawDoc) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; shapeId?: string } | null>(null)
  const stroke = useRef<StrokePoint[]>([])
  const base = useRef<Uint8ClampedArray | null>(null)
  const coverage = useRef<Uint8ClampedArray | null>(null)
  const paintState = useRef<StrokePaintState | null>(null)
  const strokeLayerId = useRef<string | null>(null)
  const frame = useRef(0)

  function selectedLayer() {
    return doc.layers.find((l) => l.id === doc.selectedLayerId) || doc.layers[0] || null
  }

  function liveBrush(): BrushSettings {
    const next = { ...brush, color, erase: false }
    if (wetLive()) next.flow = (next.flow ?? 1) * (next.opacity ?? 1)
    return next
  }

  function wetLive() {
    return tool === 'brush' && ((brush.wet ?? 0) > 0 || (brush.pickup ?? 0) > 0)
  }

  function previewWorking() {
    const layerId = strokeLayerId.current
    if (!coverage.current || !layerId) return
    if (wetLive()) {
      blit(rasterizeRgbaWithLayer(doc, { layerId, rgba: coverage.current }))
      return
    }
    if (!base.current) return
    const preview = new Uint8ClampedArray(base.current)
    compositeStroke(preview, coverage.current, brush.opacity ?? 1, { erase: tool === 'eraser' })
    blit(rasterizeRgbaWithLayer(doc, { layerId, rgba: preview }))
  }

  function blit(buf: Uint8ClampedArray) {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (canvas.width !== doc.width || canvas.height !== doc.height) {
      canvas.width = doc.width
      canvas.height = doc.height
    }
    const image = ctx.createImageData(doc.width, doc.height)
    image.data.set(buf)
    ctx.putImageData(image, 0, 0)
  }

  useEffect(() => {
    if (stroke.current.length) return
    blit(rasterizeRgba(doc))
  }, [doc])

  function pos(ev: React.PointerEvent<HTMLCanvasElement>): StrokePoint {
    const canvas = ref.current
    if (!canvas) return { x: 0, y: 0, pressure: 0.85, t: ev.timeStamp }
    const r = canvas.getBoundingClientRect()
    return {
      x: ((ev.clientX - r.left) / r.width) * doc.width,
      y: ((ev.clientY - r.top) / r.height) * doc.height,
      pressure: normalizePressure(ev.pressure, ev.pointerType),
      t: ev.timeStamp,
    }
  }

  function onPointerDown(ev: React.PointerEvent<HTMLCanvasElement>) {
    const raw = pos(ev)
    drag.current = { x: raw.x, y: raw.y }
    ev.currentTarget.setPointerCapture(ev.pointerId)
    if (tool === 'fill') {
      onDoc(fillRegion(doc, color))
      return
    }
    if (tool === 'rect' || tool === 'ellipse') {
      const next = addShape(doc, {
        kind: tool === 'ellipse' ? 'ellipse' : 'rect',
        x: raw.x,
        y: raw.y,
        w: 1,
        h: 1,
        fill: color,
      })
      drag.current = { x: raw.x, y: raw.y, shapeId: next.selectedShapeIds[0] }
      onDoc(next)
      return
    }
    if (tool === 'brush' || tool === 'eraser') {
      const layer = selectedLayer()
      if (!layer) return
      stroke.current = [raw]
      strokeLayerId.current = layer.id
      base.current = rasterizeLayer(doc, layer)
      coverage.current = wetLive()
        ? new Uint8ClampedArray(base.current)
        : new Uint8ClampedArray(doc.width * doc.height * 4)
      paintState.current = createStrokePaintState(raw)
      paintStroke(coverage.current, doc.width, doc.height, [raw], liveBrush(), {
        state: paintState.current,
      })
      previewWorking()
    }
  }

  function onPointerMove(ev: React.PointerEvent<HTMLCanvasElement>) {
    if (!drag.current) return
    const raw = pos(ev)
    if ((tool === 'rect' || tool === 'ellipse') && drag.current.shapeId) {
      const x = Math.min(drag.current.x, raw.x)
      const y = Math.min(drag.current.y, raw.y)
      const w = Math.max(1, Math.abs(raw.x - drag.current.x))
      const h = Math.max(1, Math.abs(raw.y - drag.current.y))
      onDoc(updateShape(doc, drag.current.shapeId, { x, y, w, h }))
      return
    }
    if ((tool === 'brush' || tool === 'eraser') && coverage.current && paintState.current) {
      const prev = stroke.current[stroke.current.length - 1]
      const p = prev ? nextSmoothedPoint(prev, raw, brush.smoothing ?? 0) : raw
      stroke.current.push(p)
      paintStroke(
        coverage.current,
        doc.width,
        doc.height,
        prev ? [prev, p] : [p],
        liveBrush(),
        { state: paintState.current },
      )
      if (!frame.current) {
        frame.current = window.requestAnimationFrame(() => {
          frame.current = 0
          previewWorking()
        })
      }
    }
  }

  function onPointerUp() {
    if ((tool === 'brush' || tool === 'eraser') && coverage.current && stroke.current.length) {
      const painted = coverage.current
      const layerId = strokeLayerId.current
      const inPlace = wetLive()
      stroke.current = []
      base.current = null
      coverage.current = null
      paintState.current = null
      strokeLayerId.current = null
      if (frame.current) {
        window.cancelAnimationFrame(frame.current)
        frame.current = 0
      }
      onDoc(
        inPlace
          ? writeLayerRgba(doc, painted, layerId || undefined)
          : commitStrokeOnLayer(doc, painted, {
              ...brush,
              color,
              erase: tool === 'eraser',
            }),
      )
    }
    drag.current = null
  }

  return (
    <canvas
      ref={ref}
      className="draw-canvas"
      width={doc.width}
      height={doc.height}
      aria-label="画布"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  )
}
