import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import { Button } from './Button'
import { useT } from '../lib/i18n/react'
import { pushOverlayBack } from '../lib/overlayBack'
import {
  clampWallpaperCoverPan,
  wallpaperCoverCropRect,
  wallpaperCoverFromRect,
  wallpaperCoverScale,
  wallpaperCoverZoomAt,
  type WallpaperCoverCrop,
  type WallpaperCoverTransform,
} from '../lib/hostWallpaperCrop.ts'

type Draft = {
  url: string
  blob: Blob
  name?: string
  crop?: WallpaperCoverCrop
}

interface Props {
  draft: Draft
  busy?: boolean
  onCancel: () => void
  onApply: (crop: WallpaperCoverCrop) => void
}

function pointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function WallpaperCropOverlay({ draft, busy, onCancel, onApply }: Props) {
  const t = useT()
  const stageRef = useRef<HTMLDivElement>(null)
  const transformRef = useRef<WallpaperCoverTransform>({
    scale: 1,
    panX: 0,
    panY: 0,
  })
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchRef = useRef<{
    dist: number
    scale: number
    originX: number
    originY: number
    panX: number
    panY: number
  } | null>(null)
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null,
  )
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [view, setView] = useState({ w: 0, h: 0 })
  const [transform, setTransform] = useState<WallpaperCoverTransform>(
    transformRef.current,
  )

  useEffect(() => {
    return pushOverlayBack(() => {
      onCancel()
      return true
    }, 'wallpaper-crop')
  }, [onCancel])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      setNatural({ w: img.naturalWidth, h: img.naturalHeight })
    }
    img.src = draft.url
  }, [draft.url])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const read = () => {
      setView({ w: el.clientWidth, h: el.clientHeight })
    }
    read()
    const obs = new ResizeObserver(read)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    if (!natural || view.w < 8 || view.h < 8) return
    const next = draft.crop
      ? wallpaperCoverFromRect({
          imageWidth: natural.w,
          imageHeight: natural.h,
          viewWidth: view.w,
          viewHeight: view.h,
          crop: draft.crop,
        })
      : { scale: 1, panX: 0, panY: 0 }
    transformRef.current = next
    setTransform(next)
  }, [natural, view.w, view.h, draft.crop])

  const commitTransform = (next: WallpaperCoverTransform) => {
    transformRef.current = next
    setTransform(next)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const pts = [...pointersRef.current.values()]
    if (pts.length >= 2) {
      dragRef.current = null
      pinchRef.current = {
        dist: pointerDistance(pts[0], pts[1]),
        scale: transformRef.current.scale,
        originX: (pts[0].x + pts[1].x) / 2,
        originY: (pts[0].y + pts[1].y) / 2,
        panX: transformRef.current.panX,
        panY: transformRef.current.panY,
      }
      return
    }
    pinchRef.current = null
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      panX: transformRef.current.panX,
      panY: transformRef.current.panY,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!natural || view.w < 8) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const pts = [...pointersRef.current.values()]
    const box = {
      imageWidth: natural.w,
      imageHeight: natural.h,
      viewWidth: view.w,
      viewHeight: view.h,
    }
    if (pts.length >= 2 && pinchRef.current) {
      const dist = pointerDistance(pts[0], pts[1])
      const originX = (pts[0].x + pts[1].x) / 2
      const originY = (pts[0].y + pts[1].y) / 2
      const ratio = pinchRef.current.dist > 0 ? dist / pinchRef.current.dist : 1
      commitTransform(
        wallpaperCoverZoomAt({
          ...box,
          scale: pinchRef.current.scale,
          panX: pinchRef.current.panX,
          panY: pinchRef.current.panY,
          nextScale: pinchRef.current.scale * ratio,
          originX,
          originY,
        }),
      )
      return
    }
    const drag = dragRef.current
    if (!drag || pts.length !== 1) return
    commitTransform(
      clampWallpaperCoverPan({
        ...box,
        scale: transformRef.current.scale,
        panX: drag.panX + event.clientX - drag.x,
        panY: drag.panY + event.clientY - drag.y,
      }),
    )
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId)
    if (pointersRef.current.size < 2) pinchRef.current = null
    if (pointersRef.current.size === 0) dragRef.current = null
  }

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!natural || view.w < 8) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    const nextScale =
      transformRef.current.scale * (event.deltaY < 0 ? 1.08 : 1 / 1.08)
    commitTransform(
      wallpaperCoverZoomAt({
        imageWidth: natural.w,
        imageHeight: natural.h,
        viewWidth: view.w,
        viewHeight: view.h,
        scale: transformRef.current.scale,
        panX: transformRef.current.panX,
        panY: transformRef.current.panY,
        nextScale,
        originX: event.clientX - rect.left,
        originY: event.clientY - rect.top,
      }),
    )
  }

  const apply = () => {
    if (!natural || view.w < 8) return
    const crop = wallpaperCoverCropRect({
      imageWidth: natural.w,
      imageHeight: natural.h,
      viewWidth: view.w,
      viewHeight: view.h,
      ...transformRef.current,
    })
    if (!crop) return
    onApply(crop)
  }

  const cover =
    natural && view.w >= 8
      ? wallpaperCoverScale(natural.w, natural.h, view.w, view.h)
      : 1
  const userScale = cover * transform.scale
  const dispW = (natural?.w ?? 0) * userScale
  const dispH = (natural?.h ?? 0) * userScale
  const left = view.w ? (view.w - dispW) / 2 + transform.panX : 0
  const top = view.h ? (view.h - dispH) / 2 + transform.panY : 0

  return (
    <div className="wallpaper-crop" role="dialog" aria-modal="true">
      <div
        ref={stageRef}
        className="wallpaper-crop-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        {natural ? (
          <img
            className="wallpaper-crop-image"
            src={draft.url}
            alt=""
            draggable={false}
            style={{
              width: dispW,
              height: dispH,
              transform: `translate(${left}px, ${top}px)`,
            }}
          />
        ) : null}
        <div className="wallpaper-crop-mask" aria-hidden="true" />
      </div>
      <div className="wallpaper-crop-bar wallpaper-crop-bar-top">
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          {t('settings.common.cancel')}
        </Button>
      </div>
      <div className="wallpaper-crop-bar wallpaper-crop-bar-bottom">
        <Button variant="primary" disabled={busy || !natural} onClick={apply}>
          {t('settings.wallpaper.apply')}
        </Button>
      </div>
    </div>
  )
}
