import { t } from '../i18n/runtime.ts'
import {
  CAMERA_DEFAULT_MAX_EDGE,
  clampCameraMaxEdge,
  InferBusyGate,
  normalizeFacing,
  type CameraFacing,
} from './hostCameraGeometry.ts'
import {
  canLiveHostCamera,
  canTransferImageBitmap,
  grabVideoFrame,
  hostCameraLockReason,
  openHostCameraStream,
  releaseHostCamera,
  stopMediaStream,
  tryAcquireHostCamera,
} from './hostCameraSession.ts'
// Leaf module. The hostCapabilityMesh barrel is still initializing when this file loads.
import { registerLocalHostSlotProbe } from '../meshBridge.ts'
import { type MinePeerSensorSession } from '../meshBridge.ts'

export type CameraBridgeRequest = {
  source: 'sepzok-camera'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

const CAMERA_BRIDGE_METHODS = new Set(['start', 'stop'])
/** Peer still pulls must stay ≥ Android CameraCaptureCore min interval. */
const PEER_FRAME_INTERVAL_MS = 250

export function isCameraBridgeRequest(data: unknown): data is CameraBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as CameraBridgeRequest
  return (
    d.source === 'sepzok-camera' &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string' &&
    CAMERA_BRIDGE_METHODS.has(d.method)
  )
}

export function isCameraFrameAck(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const d = data as { source?: string; type?: string }
  return d.source === 'sepzok-camera' && d.type === 'frame-ack'
}

type FrameListener = (frame: { bitmap: ImageBitmap; width: number; height: number }) => void

let stream: MediaStream | null = null
let video: HTMLVideoElement | null = null
let hiddenHost: HTMLDivElement | null = null
let canvas: HTMLCanvasElement | null = null
let raf = 0
let maxEdge = CAMERA_DEFAULT_MAX_EDGE
let facing: CameraFacing = 'user'
const transferGate = new InferBusyGate()
const frameListeners = new Set<FrameListener>()
let tickHook: ((video: HTMLVideoElement, canvas: HTMLCanvasElement) => void) | null = null

let peerSession: MinePeerSensorSession | null = null
let peerPollTimer = 0
let peerPollBusy = false

export function isHostCameraPreviewLive(): boolean {
  return Boolean((stream && video) || peerSession)
}

export function hostCameraVideoEl(): HTMLVideoElement | null {
  return video
}

export function hostCameraCanvasEl(): HTMLCanvasElement | null {
  return canvas
}

export function setHostCameraTickHook(
  hook: ((video: HTMLVideoElement, canvas: HTMLCanvasElement) => void) | null,
): void {
  tickHook = hook
}

export function addCameraFrameListener(fn: FrameListener): () => void {
  frameListeners.add(fn)
  return () => {
    frameListeners.delete(fn)
  }
}

function ensureHiddenVideo(): HTMLVideoElement {
  if (video) return video
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText =
    'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-8px;top:-8px;'
  const el = document.createElement('video')
  el.playsInline = true
  el.muted = true
  el.autoplay = true
  el.setAttribute('playsinline', '')
  host.append(el)
  document.body.appendChild(host)
  hiddenHost = host
  video = el
  return el
}

function stopPump(): void {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

function stopPeerPoll(): void {
  if (peerPollTimer) {
    clearTimeout(peerPollTimer)
    peerPollTimer = 0
  }
  peerPollBusy = false
  if (peerSession) {
    try {
      peerSession.close()
    } catch {
      /* ignore */
    }
    peerSession = null
  }
}

function teardownPreview(): void {
  stopPump()
  stopPeerPoll()
  transferGate.end()
  stopMediaStream(stream)
  stream = null
  if (video) video.srcObject = null
  video = null
  hiddenHost?.remove()
  hiddenHost = null
  canvas = null
  releaseHostCamera('camera')
}

function loop(): void {
  if (!video || !canvas) return
  if (video.readyState < 2) {
    raf = requestAnimationFrame(loop)
    return
  }
  const grab = grabVideoFrame(video, canvas, maxEdge)
  tickHook?.(video, canvas)
  if (grab && frameListeners.size && transferGate.tryBegin()) {
    void (async () => {
      try {
        const image = new ImageData(grab.width, grab.height)
        image.data.set(grab.data)
        const bitmap = await createImageBitmap(image)
        for (const fn of frameListeners) {
          try {
            fn({ bitmap, width: grab.width, height: grab.height })
          } catch {
            /* drop subscriber errors */
          }
        }
      } catch {
        transferGate.end()
      }
    })()
  }
  raf = requestAnimationFrame(loop)
}

function schedulePeerPoll(): void {
  if (!peerSession) return
  peerPollTimer = window.setTimeout(() => {
    void pullPeerFrameTick()
  }, PEER_FRAME_INTERVAL_MS)
}

async function pullPeerFrameTick(): Promise<void> {
  if (!peerSession || peerPollBusy) {
    schedulePeerPoll()
    return
  }
  peerPollBusy = true
  try {
    const { pullMinePeerCameraFrame } = await import(
      '../meshBridge.ts'
    )
    const pull = await pullMinePeerCameraFrame(peerSession, {
      maxShortSide: maxEdge,
      facing,
    })
    if (pull.ok && (pull.handle || pull.imageBase64) && frameListeners.size && transferGate.tryBegin()) {
      try {
        let blob: Blob
        if (pull.handle) {
          const res = await fetch(pull.handle)
          if (!res.ok) throw new Error('读取失败')
          blob = await res.blob()
        } else {
          const bin = atob(pull.imageBase64 || '')
          const bytes = new Uint8Array(bin.length)
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
          blob = new Blob([bytes], { type: pull.mime || 'image/jpeg' })
        }
        const bitmap = await createImageBitmap(blob)
        for (const fn of frameListeners) {
          try {
            fn({ bitmap, width: bitmap.width, height: bitmap.height })
          } catch {
            /* drop */
          }
        }
      } catch {
        transferGate.end()
      }
    }
  } catch {
    /* peer offline — keep polling until stop */
  } finally {
    peerPollBusy = false
    schedulePeerPoll()
  }
}

async function tryStartPeerCameraPreview(opts?: {
  /** Local open already failed — do not treat getUserMedia as “local ready”. */
  forcePeer?: boolean
}): Promise<{
  ok: boolean
  reason?: string
  facing?: CameraFacing
  maxEdge?: number
} | null> {
  const {
    openMinePeerSensorSession,
  } = await import('../meshBridge.ts')
  let session: MinePeerSensorSession | null = null
  try {
    session = await openMinePeerSensorSession(
      'device.camera',
      () => !opts?.forcePeer && canLiveHostCamera(),
    )
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: string }).code || '')
        : ''
    if (code === 'sensor_denied' || code === 'permission_denied') {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : '对面没有允许使用相机',
      }
    }
    return null
  }
  if (!session) return null
  peerSession = session
  schedulePeerPoll()
  return { ok: true, facing, maxEdge }
}

export function ackCameraFrame(): void {
  transferGate.end()
}

export async function startHostCameraPreview(params?: Record<string, unknown>): Promise<{
  ok: boolean
  reason?: string
  facing?: CameraFacing
  maxEdge?: number
}> {
  if (!canTransferImageBitmap()) {
    return { ok: false, reason: 'unsupported' }
  }
  if (isHostCameraPreviewLive()) {
    maxEdge = clampCameraMaxEdge(params?.maxEdge, maxEdge)
    facing = normalizeFacing(params?.facing, facing)
    return { ok: true, facing, maxEdge }
  }
  facing = normalizeFacing(params?.facing, 'user')
  maxEdge = clampCameraMaxEdge(params?.maxEdge)

  // Local hardware first (same contract as mic: ready local wins).
  if (canLiveHostCamera()) {
    if (!tryAcquireHostCamera('camera')) {
      return { ok: false, reason: 'busy' }
    }
    try {
      stream = await openHostCameraStream(facing)
      const el = ensureHiddenVideo()
      canvas = document.createElement('canvas')
      el.srcObject = stream
      await el.play()
      raf = requestAnimationFrame(loop)
      if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', stopHostCameraPreview)
      }
      return { ok: true, facing, maxEdge }
    } catch (err) {
      teardownPreview()
      // Fall through to peer after local open failed.
      const message = err instanceof Error ? err.message : String(err)
      const peer = await tryStartPeerCameraPreview({ forcePeer: true })
      if (peer) {
        if (typeof window !== 'undefined') {
          window.addEventListener('pagehide', stopHostCameraPreview)
        }
        return peer
      }
      return { ok: false, reason: message || 'cameraDenied' }
    }
  }

  const peer = await tryStartPeerCameraPreview()
  if (peer) {
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', stopHostCameraPreview)
    }
    return peer
  }
  return { ok: false, reason: 'need_live_preview' }
}

export function stopHostCameraPreview(): { ok: boolean } {
  if (typeof window !== 'undefined') {
    window.removeEventListener('pagehide', stopHostCameraPreview)
  }
  teardownPreview()
  return { ok: true }
}

export async function handleCameraBridgeRequest(
  req: CameraBridgeRequest,
): Promise<unknown> {
  if (req.method === 'start') {
    return startHostCameraPreview(req.params)
  }
  if (req.method === 'stop') {
    return stopHostCameraPreview()
  }
  throw new Error(t('chrome.media.scan.unavailable'))
}

export function hostCameraLockBusyReason(): string | null {
  return hostCameraLockReason()
}

// Probe at module load (function ref only — invoked on the host capability mesh when node-mesh is present).
registerLocalHostSlotProbe('device.camera', () => canLiveHostCamera())
