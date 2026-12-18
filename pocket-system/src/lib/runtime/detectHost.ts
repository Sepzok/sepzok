import { t } from '../i18n/runtime.ts'
import {
  canUseOnDeviceDetect,
  detectOnDeviceFrame,
  detectOnDeviceStill,
  type DetectBox,
  type DetectKind,
  normalizeDetectKinds,
  OnDeviceDetectError,
  resolveInstalledDetectPackIds,
} from '../detect/ondevice/infer.ts'
import {
  DETECT_MAX_EDGE,
  InferBusyGate,
  mapFrameBoxToCover,
  clampNormBox,
  scaleSizeToMaxEdge,
} from './hostCameraGeometry.ts'
import {
  canLiveHostCamera,
  grabVideoFrame,
  hostCameraLockReason,
  openHostCameraStream,
  openHostViewfinder,
  paintCoverBoxes,
  releaseHostCamera,
  stopMediaStream,
  tryAcquireHostCamera,
  type HostViewfinder,
} from './hostCameraSession.ts'
import {
  hostCameraCanvasEl,
  hostCameraVideoEl,
  isHostCameraPreviewLive,
  setHostCameraTickHook,
} from './cameraBridgeHost.ts'

export type DetectBridgeRequest = {
  source: 'sepzok-detect'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

const DETECT_BRIDGE_METHODS = new Set(['watch', 'stop'])

export function isDetectBridgeRequest(data: unknown): data is DetectBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as DetectBridgeRequest
  return (
    d.source === 'sepzok-detect' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string' &&
    DETECT_BRIDGE_METHODS.has(d.method)
  )
}

type BoxesListener = (frame: { boxes: DetectBox[] }) => void

const boxesListeners = new Set<BoxesListener>()
const inferGate = new InferBusyGate()
let watchKinds: DetectKind[] = []
let overlay: HostViewfinder | null = null
let overlayStream: MediaStream | null = null
let overlayRaf = 0
let overlayCanvas: HTMLCanvasElement | null = null
let detectCanvas: HTMLCanvasElement | null = null
let attachedToCamera = false
let startInFlight: Promise<{ ok: boolean; reason?: string; kinds?: DetectKind[] }> | null =
  null

export function addDetectBoxesListener(fn: BoxesListener): () => void {
  boxesListeners.add(fn)
  return () => {
    boxesListeners.delete(fn)
  }
}

function emitBoxes(boxes: DetectBox[]): void {
  for (const fn of boxesListeners) {
    try {
      fn({ boxes })
    } catch {
      /* ignore */
    }
  }
}

function bytesToBase64(data: Uint8ClampedArray): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < data.length; i += chunk) {
    binary += String.fromCharCode(...data.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function grabDetectPixels(source: HTMLCanvasElement): {
  width: number
  height: number
  rgba: string
} | null {
  const size = scaleSizeToMaxEdge(source.width, source.height, DETECT_MAX_EDGE)
  if (!detectCanvas) detectCanvas = document.createElement('canvas')
  if (detectCanvas.width !== size.width || detectCanvas.height !== size.height) {
    detectCanvas.width = size.width
    detectCanvas.height = size.height
  }
  const ctx =
    detectCanvas.getContext('2d', { willReadFrequently: true }) ??
    detectCanvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(source, 0, 0, size.width, size.height)
  const image = ctx.getImageData(0, 0, size.width, size.height)
  return { width: image.width, height: image.height, rgba: bytesToBase64(image.data) }
}

function runInferFromCanvas(
  source: HTMLCanvasElement,
  mapCover?: { videoW: number; videoH: number; wrapW: number; wrapH: number },
): void {
  if (!inferGate.tryBegin()) return
  const pixels = grabDetectPixels(source)
  if (!pixels) {
    inferGate.end()
    return
  }
  try {
    const result = detectOnDeviceFrame({
      kinds: watchKinds,
      width: pixels.width,
      height: pixels.height,
      rgba: pixels.rgba,
    })
    if ('dropped' in result && result.dropped) {
      return
    }
    let boxes = result.boxes
    if (mapCover) {
      boxes = boxes.map((box) => {
        const mapped = clampNormBox(
          mapFrameBoxToCover(box, mapCover.videoW, mapCover.videoH, mapCover.wrapW, mapCover.wrapH),
        )
        return { ...box, ...mapped }
      })
      if (overlay) paintCoverBoxes(overlay.boxLayer, boxes)
    }
    emitBoxes(boxes)
  } catch {
    /* drop this frame */
  } finally {
    inferGate.end()
  }
}

function attachCameraTick(): void {
  attachedToCamera = true
  setHostCameraTickHook((_video, canvas) => {
    runInferFromCanvas(canvas)
  })
}

function detachCameraTick(): void {
  if (!attachedToCamera) return
  attachedToCamera = false
  setHostCameraTickHook(null)
}

function stopOverlay(): void {
  if (overlayRaf) cancelAnimationFrame(overlayRaf)
  overlayRaf = 0
  stopMediaStream(overlayStream)
  overlayStream = null
  overlayCanvas = null
  overlay?.close()
  overlay = null
  releaseHostCamera('detect')
}

function overlayLoop(): void {
  if (!overlay) return
  if (overlay.video.readyState < 2) {
    overlayRaf = requestAnimationFrame(overlayLoop)
    return
  }
  if (!overlayCanvas) overlayCanvas = document.createElement('canvas')
  const grab = grabVideoFrame(overlay.video, overlayCanvas, DETECT_MAX_EDGE)
  if (grab) {
    const wrap = overlay.videoWrap.getBoundingClientRect()
    runInferFromCanvas(overlayCanvas, {
      videoW: overlay.video.videoWidth,
      videoH: overlay.video.videoHeight,
      wrapW: wrap.width,
      wrapH: wrap.height,
    })
  }
  overlayRaf = requestAnimationFrame(overlayLoop)
}

function bindDetectPageHide(): void {
  if (typeof window === 'undefined') return
  window.removeEventListener('pagehide', stopDetectWatch)
  window.addEventListener('pagehide', stopDetectWatch)
}

export async function startDetectWatch(params?: Record<string, unknown>): Promise<{
  ok: boolean
  reason?: string
  kinds?: DetectKind[]
}> {
  if (startInFlight) return startInFlight
  const run = (async () => {
    if (!canUseOnDeviceDetect()) {
      throw new OnDeviceDetectError(t('settings.ondeviceDetect.needInstalled'), 'need_installed')
    }
    watchKinds = normalizeDetectKinds(params?.kinds, resolveInstalledDetectPackIds())
    if (isHostCameraPreviewLive() && hostCameraCanvasEl() && hostCameraVideoEl()) {
      attachCameraTick()
      bindDetectPageHide()
      return { ok: true, kinds: watchKinds }
    }
    if (overlay) {
      bindDetectPageHide()
      return { ok: true, kinds: watchKinds }
    }
    if (!canLiveHostCamera()) {
      return { ok: false, reason: 'need_live_preview' }
    }
    if (hostCameraLockReason() && hostCameraLockReason() !== 'detect') {
      return { ok: false, reason: 'busy' }
    }
    if (!tryAcquireHostCamera('detect')) {
      return { ok: false, reason: 'busy' }
    }
    try {
      overlayStream = await openHostCameraStream('environment')
      overlay = openHostViewfinder({
        title: t('chrome.media.detect.title'),
        hint: t('chrome.media.detect.hint'),
        stream: overlayStream,
        onClose: () => {
          void stopDetectWatch()
        },
      })
      overlayRaf = requestAnimationFrame(overlayLoop)
      bindDetectPageHide()
      return { ok: true, kinds: watchKinds }
    } catch (err) {
      stopOverlay()
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, reason: message || 'cameraDenied' }
    }
  })()
  startInFlight = run
  try {
    return await run
  } finally {
    if (startInFlight === run) startInFlight = null
  }
}

export function stopDetectWatch(): { ok: boolean } {
  if (typeof window !== 'undefined') {
    window.removeEventListener('pagehide', stopDetectWatch)
  }
  detachCameraTick()
  stopOverlay()
  emitBoxes([])
  return { ok: true }
}

export async function handleDetectBridgeRequest(
  req: DetectBridgeRequest,
): Promise<unknown> {
  if (req.method === 'watch') {
    return startDetectWatch(req.params)
  }
  if (req.method === 'stop') {
    return stopDetectWatch()
  }
  throw new Error(t('chrome.media.scan.unavailable'))
}

export async function detectStillFromHost(input: {
  source: unknown
  kinds?: unknown
}): Promise<{ boxes: DetectBox[]; cancelled?: boolean }> {
  return detectOnDeviceStill(input)
}
