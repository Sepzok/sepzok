import { useEffect, useMemo, useState } from 'react'
import { addLayer, deleteLayer, emptyDoc, setCanvasSize, setSelection, updateLayer } from '../doc/ops.ts'
import { exportActorParts, exportPngBytes, exportPreviewDataUrl, exportSheet, serializeDoc } from '../doc/export.ts'
import { parseDrawDoc } from '../doc/ops.ts'
import type { BrushSettings } from '../doc/brush.ts'
import { BRUSH_PRESETS, brushFromPreset } from '../doc/presets.ts'
import { DEFAULT_DOC_SIZE, MAX_SIZE, type DrawDoc } from '../doc/types.ts'
import { importHostDoc, loadWorksIndex, upsertWork } from '../store/works.ts'
import { CanvasView, type DrawTool } from '../ui/CanvasView.tsx'
import { ActionBar, Act } from './ActionBar.tsx'
import { AiBar } from './AiBar.tsx'
import { Ico, ic } from './icons.tsx'
import type { DrawHost } from './host.ts'
import { LibraryPage } from './LibraryPage.tsx'

const TOOLS: Array<{ id: DrawTool; label: string }> = [
  { id: 'brush', label: '画笔' },
  { id: 'eraser', label: '橡皮擦' },
  { id: 'fill', label: '填充' },
  { id: 'select', label: '选择' },
]

const SHAPES: Array<{ id: DrawTool; label: string }> = [
  { id: 'rect', label: '矩形' },
  { id: 'ellipse', label: '椭圆' },
]

const CANVAS_SIZES = [512, 1024, 2048] as const

type Drawer = 'none' | 'brush' | 'shape' | 'layers' | 'chat'

function objectDepth(drawer: Drawer): 'idle' | 'overlay' | 'half' | 'full' {
  if (drawer === 'shape') return 'overlay'
  if (drawer === 'brush' || drawer === 'layers') return 'half'
  if (drawer === 'chat') return 'full'
  return 'idle'
}

export function DrawShell({ host }: { host: DrawHost }) {
  const [surface, setSurface] = useState<'library' | 'work'>(() => (host.initialDoc ? 'work' : 'library'))
  const [workId, setWorkId] = useState<string | null>(null)
  const [doc, setDoc] = useState<DrawDoc>(
    () => host.initialDoc || emptyDoc({ width: DEFAULT_DOC_SIZE, height: DEFAULT_DOC_SIZE, kind: 'sprite' }),
  )
  const [tool, setTool] = useState<DrawTool>('brush')
  const [color, setColor] = useState('#c45c26')
  const [presetId, setPresetId] = useState<(typeof BRUSH_PRESETS)[number]['id']>('hard-round')
  const [brush, setBrush] = useState<BrushSettings>(() => brushFromPreset('hard-round', { size: 28 }))
  const [toast, setToast] = useState('')
  const [drawer, setDrawer] = useState<Drawer>('none')
  const [busy, setBusy] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [previewMax, setPreviewMax] = useState(false)

  const colors = useMemo(() => doc.palette, [doc.palette])

  useEffect(() => {
    if (surface !== 'work' || !workId) return
    const flush = () => upsertWork(loadWorksIndex(), doc, workId)
    const t = window.setTimeout(flush, 400)
    window.addEventListener('pagehide', flush)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('pagehide', flush)
    }
  }, [doc, surface, workId])

  function patchBrush(patch: Partial<BrushSettings>) {
    setBrush((cur) => ({ ...cur, ...patch }))
  }

  function applyPreset(id: (typeof BRUSH_PRESETS)[number]['id']) {
    setPresetId(id)
    setBrush((cur) => brushFromPreset(id, { size: cur.size, color: cur.color }))
  }
  const shapeOn = tool === 'rect' || tool === 'ellipse'
  const depth = objectDepth(drawer)
  const selectedLayer = doc.layers.find((row) => row.id === doc.selectedLayerId)

  function showToast(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2400)
  }

  function toggle(next: Drawer) {
    setDrawer((cur) => (cur === next ? 'none' : next))
  }

  function pickTool(next: DrawTool) {
    setTool(next)
    setDrawer(next === 'brush' || next === 'eraser' ? 'brush' : 'none')
  }

  function openDrawer(next: Drawer) {
    setDrawer((cur) => (cur === next ? 'none' : next))
  }

  function backToL1() {
    setDrawer('none')
  }

  async function deliver() {
    setBusy(true)
    try {
      const png = exportPngBytes(doc)
      const extras =
        doc.kind === 'sheet'
          ? { sheet: { png: exportPngBytes(doc).buffer as ArrayBuffer, frames: exportSheet(doc).frames } }
          : doc.kind === 'actor-parts'
            ? {
                parts: exportActorParts(doc).map((p) => ({
                  name: p.name,
                  png: Uint8Array.from(atob(p.pngBase64), (c) => c.charCodeAt(0)).buffer,
                })),
              }
            : undefined
      if (host.onDeliver) {
        await host.onDeliver(png.buffer as ArrayBuffer, doc, extras)
        showToast('已交回')
      } else {
        downloadBytes(`${doc.name || 'sprite'}.png`, png, 'image/png')
        downloadText(`${doc.name || 'sprite'}.p2d.json`, serializeDoc(doc))
        showToast('已保存')
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    try {
      const png = exportPngBytes(doc)
      const file = new File([png], `${doc.name || 'sprite'}.png`, { type: 'image/png' })
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean }
      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({ files: [file], title: doc.name || '画素材' })
        return
      }
      downloadBytes(file.name, png, 'image/png')
      showToast('已保存')
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e))
    }
  }

  function leaveWork() {
    const id = workId || (host.initialDoc ? importHostDoc(doc).id : null)
    if (id) {
      let thumb: string | undefined
      try {
        thumb = exportPreviewDataUrl(doc)
      } catch {
        thumb = undefined
      }
      upsertWork(loadWorksIndex(), doc, id, thumb)
    }
    setWorkId(null)
    setSurface('library')
  }

  const overlay =
    drawer === 'shape' ? (
      <>
        {SHAPES.map((item) => (
          <Act
            key={item.id}
            label={item.label}
            icon={<Ico d={item.id === 'rect' ? ic.rect : ic.ellipse} />}
            pressed={tool === item.id}
            onClick={() => setTool(item.id)}
          />
        ))}
      </>
    ) : depth === 'half' || depth === 'full' ? (
      true
    ) : undefined

  if (surface === 'library') {
    return (
      <LibraryPage
        host={host}
        onOpen={(next, id) => {
          setDoc(next)
          setWorkId(id)
          setSurface('work')
        }}
      />
    )
  }

  return (
    <div className="draw-shell" data-depth={depth} data-preview={previewMax ? 'max' : 'fit'}>
      <header className="draw-top">
        <button type="button" className="works-back" onClick={leaveWork}>
          <Ico d={ic.back} />
          <span>画稿</span>
        </button>
        <h1>{doc.name || '画素材'}</h1>
        <div className="draw-top-end">
          <div className="draw-more">
            <button type="button" className="draw-ghost" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
              更多
            </button>
            {moreOpen ? (
              <div className="draw-more-pop" role="menu">
                <button
                  type="button"
                  className="draw-ghost"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false)
                    void share()
                  }}
                >
                  分享
                </button>
                <button
                  type="button"
                  className="draw-ghost"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false)
                    downloadBytes(`${doc.name || 'sprite'}.png`, exportPngBytes(doc), 'image/png')
                    downloadText(`${doc.name || 'sprite'}.p2d.json`, serializeDoc(doc))
                    showToast('已保存')
                  }}
                >
                  保存
                </button>
              </div>
            ) : null}
          </div>
          <button type="button" className="export-btn" disabled={busy} onClick={() => void deliver()}>
            {host.onDeliver ? '交回' : '导出'}
          </button>
        </div>
      </header>

      <div className="draw-stage">
        <CanvasView doc={doc} tool={tool} color={color} brush={brush} onDoc={setDoc} />
      </div>

      <div className="draw-objbar">
        <span className="draw-objbar-meta">{selectedLayer ? selectedLayer.name : `${doc.layers.length} 个图层`}</span>
        <div className="draw-objbar-tools">
          <button
            type="button"
            className="icon-btn"
            aria-label={previewMax ? '退出放大' : '放大预览'}
            aria-pressed={previewMax}
            onClick={() => setPreviewMax((v) => !v)}
          >
            <Ico d={previewMax ? ic.collapse : ic.expand} />
          </button>
        </div>
      </div>

      <div className="draw-object">
        <div className="draw-clips" role="listbox" aria-label="图层">
          {doc.layers.map((layer) => (
            <button
              key={layer.id}
              type="button"
              className="draw-clip"
              role="option"
              aria-selected={doc.selectedLayerId === layer.id}
              onClick={() => setDoc(setSelection(doc, { layerId: layer.id }))}
            >
              {layer.visible ? '' : '隐藏 '}
              {layer.name}
            </button>
          ))}
          {doc.layers.length === 0 ? <p className="draw-clip-empty">还没有图层</p> : null}
        </div>
        <div className="draw-pane">
          {drawer === 'chat' ? <AiBar host={host} doc={doc} onDoc={setDoc} sheetOpen /> : null}
          {drawer === 'brush' ? (
            <div className="draw-l2">
              <div className="draw-field">
                <span className="draw-field-label">画笔</span>
                <div className="draw-field-control" role="listbox" aria-label="画笔">
                  {BRUSH_PRESETS.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      className="draw-chip"
                      role="option"
                      aria-selected={presetId === row.id}
                      aria-pressed={presetId === row.id}
                      onClick={() => applyPreset(row.id)}
                    >
                      {row.label}
                    </button>
                  ))}
                </div>
              </div>
              <BrushSlider
                label="粗细"
                value={brush.size}
                min={1}
                max={160}
                onChange={(n) => patchBrush({ size: n })}
              />
              <BrushSlider
                label="硬度"
                value={Math.round(brush.hardness * 100)}
                min={0}
                max={100}
                onChange={(n) => patchBrush({ hardness: n / 100 })}
              />
              <BrushSlider
                label="浓度"
                value={Math.round((brush.opacity ?? 1) * 100)}
                min={5}
                max={100}
                onChange={(n) => patchBrush({ opacity: n / 100 })}
              />
              <BrushSlider
                label="流量"
                value={Math.round((brush.flow ?? 1) * 100)}
                min={5}
                max={100}
                onChange={(n) => patchBrush({ flow: n / 100 })}
              />
              <BrushSlider
                label="间距"
                value={Math.round((brush.spacing ?? 0.28) * 100)}
                min={4}
                max={400}
                onChange={(n) => patchBrush({ spacing: n / 100 })}
              />
              <BrushSlider
                label="湿混"
                value={Math.round((brush.wet ?? 0) * 100)}
                min={0}
                max={100}
                onChange={(n) => patchBrush({ wet: n / 100, pickup: n > 0 ? Math.max(brush.pickup ?? 0, n / 250) : 0 })}
              />
              <div className="draw-field">
                <span className="draw-field-label">颜色</span>
                <div className="draw-palette" role="listbox" aria-label="颜色">
                  {colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="draw-swatch"
                      style={{ background: c }}
                      aria-label={c}
                      aria-pressed={color === c}
                      onClick={() => setColor(c)}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : null}
          {drawer === 'layers' ? (
            <div className="draw-l2">
              <div className="draw-field">
                <span className="draw-field-label">画布</span>
                <div className="draw-field-control">
                  {CANVAS_SIZES.filter((n) => n <= MAX_SIZE).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="draw-chip"
                      aria-pressed={doc.width === n && doc.height === n}
                      onClick={() => setDoc(setCanvasSize(doc, n, n))}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="draw-field">
                <span className="draw-field-label">图层</span>
                <div className="draw-field-control">
                  <button
                    type="button"
                    className="draw-chip"
                    onClick={() => {
                      if (selectedLayer) setDoc(updateLayer(doc, selectedLayer.id, { visible: !selectedLayer.visible }))
                    }}
                  >
                    {selectedLayer?.visible === false ? '显示' : '隐藏'}
                  </button>
                  <button
                    type="button"
                    className="draw-chip"
                    onClick={() => {
                      if (doc.selectedLayerId) setDoc(deleteLayer(doc, doc.selectedLayerId))
                    }}
                  >
                    删除
                  </button>
                  <button type="button" className="draw-chip" onClick={() => setDoc(addLayer(doc))}>
                    加一层
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <ActionBar label={depth === 'idle' ? '工具' : '返回'} overlay={overlay} onBack={backToL1}>
        <Act label="画笔" icon={<Ico d={ic.brush} />} pressed={tool === 'brush'} onClick={() => pickTool('brush')} />
        <Act label="橡皮擦" icon={<Ico d={ic.eraser} />} pressed={tool === 'eraser'} onClick={() => pickTool('eraser')} />
        <Act label="填充" icon={<Ico d={ic.fill} />} pressed={tool === 'fill'} onClick={() => pickTool('fill')} />
        <Act label="选择" icon={<Ico d={ic.select} />} pressed={tool === 'select'} onClick={() => pickTool('select')} />
        <Act label="形状" icon={<Ico d={ic.shape} />} pressed={shapeOn} onClick={() => toggle('shape')} />
        <Act label="图层" icon={<Ico d={ic.layers} />} pressed={drawer === 'layers'} onClick={() => openDrawer('layers')} />
        <Act label="对话" icon={<Ico d={ic.chat} />} pressed={drawer === 'chat'} onClick={() => openDrawer('chat')} />
      </ActionBar>
      {toast ? <div className="draw-toast">{toast}</div> : null}
    </div>
  )
}

function BrushSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (n: number) => void
}) {
  function fromClientX(el: HTMLElement, clientX: number) {
    const r = el.getBoundingClientRect()
    const t = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
    return Math.round(min + t * (max - min))
  }

  return (
    <label className="draw-slider">
      <span>{label}</span>
      <div
        className="draw-slider-track"
        role="slider"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        tabIndex={0}
        onPointerDown={(ev) => {
          ev.currentTarget.setPointerCapture(ev.pointerId)
          onChange(fromClientX(ev.currentTarget, ev.clientX))
        }}
        onPointerMove={(ev) => {
          if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) return
          onChange(fromClientX(ev.currentTarget, ev.clientX))
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'ArrowLeft') {
            ev.preventDefault()
            onChange(Math.max(min, value - 1))
          }
          if (ev.key === 'ArrowRight') {
            ev.preventDefault()
            onChange(Math.min(max, value + 1))
          }
        }}
      >
        <div
          className="draw-slider-fill"
          style={{ right: `${100 - ((value - min) / (max - min)) * 100}%` }}
        />
      </div>
      <span className="draw-slider-val">{value}</span>
    </label>
  )
}

export function loadDocFromText(text: string): DrawDoc {
  return parseDrawDoc(JSON.parse(text) as unknown)
}

function downloadBytes(name: string, bytes: Uint8Array, mime: string) {
  const blob = new Blob([bytes], { type: mime })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

function downloadText(name: string, text: string) {
  downloadBytes(name, new TextEncoder().encode(text), 'application/json')
}
