import { requestHostPermission } from '../hostPermissions.ts'
import { t } from '../i18n/runtime.ts'
import { pushOverlayBack } from '../overlayBack.ts'
import {
  type CameraFacing,
  scaleSizeToMaxEdge,
} from './hostCameraGeometry.ts'

export type HostCameraLockReason = 'scan' | 'camera' | 'detect'

export type HostCameraGrab = {
  data: Uint8ClampedArray
  width: number
  height: number
}

type HostCameraLock = {
  reason: HostCameraLockReason
}

let lock: HostCameraLock | null = null

export function hostCameraLockReason(): HostCameraLockReason | null {
  return lock?.reason ?? null
}

export function tryAcquireHostCamera(reason: HostCameraLockReason): boolean {
  if (lock && lock.reason !== reason) return false
  lock = { reason }
  return true
}

export function releaseHostCamera(reason: HostCameraLockReason): void {
  if (lock?.reason === reason) lock = null
}

export function canLiveHostCamera(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

export function stopMediaStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => track.stop())
}

export async function openHostCameraStream(facing: CameraFacing): Promise<MediaStream> {
  const perm = await requestHostPermission('camera')
  if (perm === 'denied') {
    throw new Error(t('chrome.media.scan.cameraDenied'))
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing } },
      audio: false,
    })
  } catch {
    throw new Error(t('chrome.media.scan.cameraDenied'))
  }
}

export function grabVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxEdge: number,
): HostCameraGrab | null {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh) return null
  const size = scaleSizeToMaxEdge(vw, vh, maxEdge)
  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width
    canvas.height = size.height
  }
  const ctx =
    canvas.getContext('2d', { willReadFrequently: true }) ?? canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, size.width, size.height)
  const image = ctx.getImageData(0, 0, size.width, size.height)
  return { data: image.data, width: image.width, height: image.height }
}

function overlayButtonCss(): string {
  return (
    'appearance:none;border:1px solid var(--color-border);' +
    'background:var(--color-bg-elevated);color:var(--color-text);min-height:44px;' +
    'min-width:72px;padding:8px 14px;border-radius:12px;font:inherit;'
  )
}

export type HostViewfinder = {
  overlay: HTMLDivElement
  video: HTMLVideoElement
  videoWrap: HTMLDivElement
  hint: HTMLParagraphElement
  boxLayer: HTMLDivElement
  close: () => void
}

export function openHostViewfinder(opts: {
  title: string
  hint: string
  stream: MediaStream
  onClose: () => void
}): HostViewfinder {
  const overlay = document.createElement('div')
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.dataset.zaogetHostCamera = '1'
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;' +
    'background:var(--color-bg);color:var(--color-text);font-family:system-ui,sans-serif;'
  const head = document.createElement('div')
  head.style.cssText =
    'display:grid;grid-template-columns:1fr auto;align-items:flex-start;' +
    'gap:12px;padding:calc(14px + var(--safe-top,0px)) 16px 12px;'
  const title = document.createElement('p')
  title.style.cssText = 'margin:0;font-size:17px;font-weight:650;line-height:1.3;'
  title.textContent = opts.title
  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.textContent = t('chrome.media.scan.close')
  closeBtn.style.cssText = overlayButtonCss() + 'align-self:flex-start;'
  head.append(title, closeBtn)
  const videoWrap = document.createElement('div')
  videoWrap.style.cssText =
    'position:relative;flex:1;margin:0 16px 16px;border-radius:18px;overflow:hidden;' +
    'background:#111;min-height:220px;'
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.autoplay = true
  video.setAttribute('playsinline', '')
  video.style.cssText = 'width:100%;height:100%;object-fit:cover;'
  const boxLayer = document.createElement('div')
  boxLayer.setAttribute('aria-hidden', 'true')
  boxLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;'
  videoWrap.append(video, boxLayer)
  const hint = document.createElement('p')
  hint.style.cssText =
    'margin:0 16px calc(16px + env(safe-area-inset-bottom,0px));font-size:14px;' +
    'color:var(--color-text-muted);'
  hint.textContent = opts.hint
  overlay.append(head, videoWrap, hint)
  document.body.appendChild(overlay)

  let closed = false
  const popBack = pushOverlayBack(() => {
    if (closed) return false
    close()
    return true
  }, 'host-camera')

  const close = () => {
    if (closed) return
    closed = true
    popBack()
    overlay.remove()
    opts.onClose()
  }
  closeBtn.addEventListener('click', close)
  video.srcObject = opts.stream
  void video.play().catch(() => {
    close()
  })
  return { overlay, video, videoWrap, hint, boxLayer, close }
}

export function paintCoverBoxes(
  layer: HTMLElement,
  boxes: Array<{ x: number; y: number; w: number; h: number; label?: string }>,
): void {
  layer.replaceChildren()
  for (const box of boxes) {
    const el = document.createElement('div')
    el.style.cssText =
      'position:absolute;border:2px solid rgba(255,255,255,.9);border-radius:8px;' +
      `left:${box.x * 100}%;top:${box.y * 100}%;width:${box.w * 100}%;height:${box.h * 100}%;`
    if (box.label) {
      const tag = document.createElement('span')
      tag.textContent = box.label
      tag.style.cssText =
        'position:absolute;left:0;top:0;transform:translateY(-100%);' +
        'background:rgba(28,25,20,.75);color:#fff;font-size:11px;padding:1px 6px;border-radius:4px;'
      el.append(tag)
    }
    layer.append(el)
  }
}

export function canTransferImageBitmap(): boolean {
  return (
    typeof createImageBitmap === 'function' &&
    typeof MessageChannel === 'function' &&
    typeof ArrayBuffer === 'function'
  )
}
