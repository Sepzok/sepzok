/**
 * Installed-app video edit via SepzokAndroid.pluginCall('create-video').
 * Call on the injected object — do not extract.
 */
import { hasNativeHostRpc, invokeNativeHostRpc } from '../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../bridgeChannel.ts'
import { parseOnDeviceBridgeError } from '../ondevice/testError.ts'

export const VIDEO_EDIT_NATIVE_EVENT = 'sepzok-video-native'
export const VIDEO_EDIT_MODULE_ID = 'video-edit-ondevice'

export type VideoEditOp = 'sideBySide' | 'trim' | 'concat'

export type VideoEditResult = {
  cancelled: boolean
  uri?: string
  name?: string
  mime?: string
  durationMs?: number
  width?: number
  height?: number
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    code?: string
    started?: boolean
    requestId?: string
    available?: boolean
  }
}

export type VideoEditNativeEvent = {
  event: 'done' | 'error' | 'cancelled'
  phase?: 'done' | 'error' | 'cancelled'
  requestId?: string
  error?: string
  code?: string
  uri?: string
  name?: string
  mime?: string
  durationMs?: number
  width?: number
  height?: number
  cancelled?: boolean
}

export function canUseVideoEdit(): boolean {
  return hasNativeHostRpc('videoRpc')
}

export function callVideoRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('videoRpc', method, JSON.stringify(body))
  if (raw == null) {
    return {
      ok: false,
      status: 501,
      body: { error: '请在安装版使用视频剪辑', code: 'unsupported' },
    }
  }
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope', code: 'video_internal' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed', code: 'video_internal' } }
  }
}

export class VideoEditError extends Error {
  readonly code: string
  constructor(message: string, code = 'video_edit') {
    super(message)
    this.name = 'VideoEditError'
    this.code = code
  }
}

function throwFrom(env: RpcEnvelope): never {
  const parsed = parseOnDeviceBridgeError(env.body, '剪辑失败', 'video_edit')
  throw new VideoEditError(parsed.message, parsed.code)
}

export function normalizeVideoEditOp(op: unknown): VideoEditOp {
  if (op === 'sideBySide' || op === 'trim' || op === 'concat') return op
  throw new VideoEditError('请选择拼接、裁切或连接', 'unknown_op')
}

export async function editVideo(input: {
  op: unknown
  startMs?: unknown
  endMs?: unknown
}): Promise<VideoEditResult> {
  if (!canUseVideoEdit()) {
    throw new VideoEditError('请在安装版使用视频剪辑', 'unsupported')
  }
  const op = normalizeVideoEditOp(input.op)
  const body: Record<string, unknown> = { op }
  if (op === 'trim') {
    if (typeof input.startMs !== 'number' || typeof input.endMs !== 'number') {
      throw new VideoEditError('裁切需要开始和结束时间', 'trim_range')
    }
    body.startMs = Math.round(input.startMs)
    body.endMs = Math.round(input.endMs)
  }
  const started = callVideoRpc('editAsync', body)
  if (!started.ok) throwFrom(started)
  const requestId =
    typeof started.body.requestId === 'string' ? started.body.requestId : ''
  return waitForVideoJob(requestId)
}

function waitForVideoJob(requestId: string): Promise<VideoEditResult> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeVideoEditNative((ev) => {
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.event === 'done' || ev.phase === 'done') {
        unsub()
        resolve({
          cancelled: false,
          uri: typeof ev.uri === 'string' ? ev.uri : '',
          name: typeof ev.name === 'string' ? ev.name : '',
          mime: typeof ev.mime === 'string' ? ev.mime : 'video/mp4',
          durationMs: typeof ev.durationMs === 'number' ? ev.durationMs : undefined,
          width: typeof ev.width === 'number' ? ev.width : undefined,
          height: typeof ev.height === 'number' ? ev.height : undefined,
        })
        return
      }
      if (ev.event === 'cancelled' || ev.phase === 'cancelled') {
        unsub()
        resolve({ cancelled: true })
        return
      }
      if (ev.event === 'error' || ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(ev, '剪辑失败', 'video_edit')
        reject(new VideoEditError(parsed.message, parsed.code))
      }
    })
  })
}

export function subscribeVideoEditNative(
  onEvent: (ev: VideoEditNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<VideoEditNativeEvent>).detail
    if (!detail || typeof detail !== 'object') return
    onEvent(detail)
  }
  return addHostCustomEventListener(VIDEO_EDIT_NATIVE_EVENT, handler)
}
