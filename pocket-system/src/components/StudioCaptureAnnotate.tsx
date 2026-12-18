import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Button } from './Button'
import { TextArea, TextInput } from './Field'
import { getLocale } from '../lib/i18n'
import { useT } from '../lib/i18n/react'
import {
  clientToNorm,
  composeCaptureAgentNote,
  finalizeCaptureMarks,
  imageContainRect,
  type CapturePoint,
  type CaptureStroke,
  type CaptureTextMark,
} from '../lib/studio/captureAnnotate'

type Tool = 'pen' | 'text'
type MarkAction =
  | { kind: 'stroke'; stroke: CaptureStroke }
  | { kind: 'text'; mark: CaptureTextMark }

interface Props {
  imageDataUrl: string
  busy?: boolean
  onCancel: () => void
  onSubmit: (payload: { dataUrl: string; note: string }) => void
}

function tokenColor(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
  return raw || fallback
}

function exportAnnotated(
  image: HTMLImageElement,
  strokes: CaptureStroke[],
  texts: CaptureTextMark[],
): string {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth || image.width
  canvas.height = image.naturalHeight || image.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return image.src
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const ink = tokenColor('--color-danger', '#c23b3b')
  const halo = tokenColor('--color-bg-elevated', '#ffffff')
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(3, canvas.width * 0.012)
  for (const stroke of strokes) {
    if (stroke.points.length < 2) continue
    ctx.beginPath()
    ctx.moveTo(stroke.points[0].x * canvas.width, stroke.points[0].y * canvas.height)
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x * canvas.width, stroke.points[i].y * canvas.height)
    }
    ctx.stroke()
  }
  const fontSize = Math.max(18, canvas.width * 0.042)
  ctx.font = `600 ${fontSize}px ${tokenColor('--font-body', 'sans-serif')}`
  ctx.textBaseline = 'top'
  for (const mark of texts) {
    const text = mark.text.trim()
    if (!text) continue
    const x = mark.x * canvas.width
    const y = mark.y * canvas.height
    ctx.lineWidth = Math.max(3, fontSize * 0.16)
    ctx.strokeStyle = halo
    ctx.strokeText(text, x, y)
    ctx.fillStyle = ink
    ctx.fillText(text, x, y)
  }
  return canvas.toDataURL('image/jpeg', 0.86)
}

export function StudioCaptureAnnotate({
  imageDataUrl,
  busy = false,
  onCancel,
  onSubmit,
}: Props) {
  const t = useT()
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const [imageReady, setImageReady] = useState(false)
  const [tool, setTool] = useState<Tool>('pen')
  const [actions, setActions] = useState<MarkAction[]>([])
  const strokes = actions.flatMap((row) =>
    row.kind === 'stroke' ? [row.stroke] : [],
  )
  const texts = actions.flatMap((row) =>
    row.kind === 'text' ? [row.mark] : [],
  )
  const [draftText, setDraftText] = useState('')
  const [pendingTextAt, setPendingTextAt] = useState<CapturePoint | null>(null)
  const [note, setNote] = useState('')
  const drawingRef = useRef<CapturePoint[] | null>(null)

  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      imageRef.current = img
      setImageReady(true)
    }
    img.onerror = () => setImageReady(false)
    img.src = imageDataUrl
  }, [imageDataUrl])

  const containFor = (box: DOMRect) => {
    const img = imageRef.current
    if (!img) return { x: 0, y: 0, w: 0, h: 0 }
    return imageContainRect(
      box.width,
      box.height,
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
    )
  }

  const paint = () => {
    const canvas = canvasRef.current
    const img = imageRef.current
    const stage = stageRef.current
    if (!canvas || !img || !stage) return
    const box = stage.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.max(1, Math.round(box.width * dpr))
    canvas.height = Math.max(1, Math.round(box.height * dpr))
    canvas.style.width = `${box.width}px`
    canvas.style.height = `${box.height}px`
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, box.width, box.height)
    const contain = containFor(box)
    ctx.drawImage(img, contain.x, contain.y, contain.w, contain.h)
    const ink = tokenColor('--color-danger', '#c23b3b')
    const halo = tokenColor('--color-bg-elevated', '#ffffff')
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = ink
    ctx.lineWidth = Math.max(2.5, contain.w * 0.012)
    const live = drawingRef.current
    const all = live ? [...strokes, { points: live }] : strokes
    for (const stroke of all) {
      if (stroke.points.length < 2) continue
      ctx.beginPath()
      ctx.moveTo(
        contain.x + stroke.points[0].x * contain.w,
        contain.y + stroke.points[0].y * contain.h,
      )
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(
          contain.x + stroke.points[i].x * contain.w,
          contain.y + stroke.points[i].y * contain.h,
        )
      }
      ctx.stroke()
    }
    const fontSize = Math.max(14, contain.w * 0.042)
    ctx.font = `600 ${fontSize}px ${tokenColor('--font-body', 'sans-serif')}`
    ctx.textBaseline = 'top'
    for (const mark of texts) {
      const text = mark.text.trim()
      if (!text) continue
      const x = contain.x + mark.x * contain.w
      const y = contain.y + mark.y * contain.h
      ctx.lineWidth = Math.max(3, fontSize * 0.16)
      ctx.strokeStyle = halo
      ctx.strokeText(text, x, y)
      ctx.fillStyle = ink
      ctx.fillText(text, x, y)
    }
  }

  useEffect(() => {
    if (!imageReady) return
    paint()
    const onResize = () => paint()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
    // paint reads the latest strokes/texts from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- local paint
  }, [imageReady, actions])

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stage = stageRef.current
    if (!stage) return null
    const box = stage.getBoundingClientRect()
    return clientToNorm(event.clientX, event.clientY, box, containFor(box))
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || busy) return
    const point = pointFromEvent(event)
    if (!point) return
    if (tool === 'text') {
      setPendingTextAt(point)
      return
    }
    drawingRef.current = [point]
    event.currentTarget.setPointerCapture(event.pointerId)
    paint()
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const point = pointFromEvent(event)
    if (!point) return
    drawingRef.current = [...drawingRef.current, point]
    paint()
  }

  const endStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const live = drawingRef.current
    drawingRef.current = null
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* already released */
    }
    if (live && live.length >= 2) {
      setActions((cur) => [...cur, { kind: 'stroke', stroke: { points: live } }])
    } else {
      paint()
    }
  }

  const placeText = () => {
    const text = draftText.trim()
    if (!text || !pendingTextAt) return
    setActions((cur) => [
      ...cur,
      { kind: 'text', mark: { ...pendingTextAt, text } },
    ])
    setDraftText('')
    setPendingTextAt(null)
  }

  const undo = () => {
    if (pendingTextAt) {
      setPendingTextAt(null)
      setDraftText('')
      return
    }
    setActions((cur) => cur.slice(0, -1))
  }

  const submit = () => {
    const img = imageRef.current
    if (!img || busy) return
    const liveTexts = finalizeCaptureMarks(
      texts,
      pendingTextAt && draftText.trim()
        ? { ...pendingTextAt, text: draftText.trim() }
        : null,
    )
    onSubmit({
      dataUrl: exportAnnotated(img, strokes, liveTexts),
      note: composeCaptureAgentNote({
        note,
        fallback: t('studio.capture.defaultNote'),
        texts: liveTexts,
        locale: getLocale() === 'en' ? 'en' : 'zh-CN',
      }),
    })
  }

  return (
    <div
      className="studio-capture-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('studio.capture.title')}
    >
      <header className="studio-capture-head">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          {t('studio.capture.cancel')}
        </Button>
        <div className="studio-capture-tools" role="toolbar" aria-label={t('studio.capture.tools')}>
          <Button
            size="sm"
            variant={tool === 'pen' ? 'primary' : 'default'}
            aria-pressed={tool === 'pen'}
            onClick={() => setTool('pen')}
          >
            {t('studio.capture.pen')}
          </Button>
          <Button
            size="sm"
            variant={tool === 'text' ? 'primary' : 'default'}
            aria-pressed={tool === 'text'}
            onClick={() => setTool('text')}
          >
            {t('studio.capture.text')}
          </Button>
          <Button size="sm" variant="ghost" onClick={undo} disabled={busy}>
            {t('studio.capture.undo')}
          </Button>
        </div>
      </header>
      <div className="studio-capture-stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          className="studio-capture-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
        />
      </div>
      {pendingTextAt ? (
        <div className="studio-capture-text-row">
          <TextInput
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={t('studio.capture.textPlaceholder')}
            aria-label={t('studio.capture.text')}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                placeText()
              }
            }}
          />
          <Button size="sm" variant="primary" onClick={placeText} disabled={!draftText.trim()}>
            {t('studio.capture.placeText')}
          </Button>
        </div>
      ) : null}
      <footer className="studio-capture-foot">
        <TextArea
          className="studio-capture-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t('studio.capture.notePlaceholder')}
          aria-label={t('studio.capture.notePlaceholder')}
          rows={2}
        />
        <Button variant="primary" onClick={submit} loading={busy} disabled={!imageReady}>
          {t('studio.capture.submit')}
        </Button>
      </footer>
    </div>
  )
}
