/**
 * Android on-device detect via SepzokAndroid.detectRpc.
 * Must call as bridge.detectRpc(...) — extracted fn breaks WebView.
 */
import { onDeviceLocalToolsEnabled } from '../../distribution/mode.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../../bridgeChannel.ts'
import { t } from '../../i18n/runtime.ts'
import { parseOnDeviceBridgeError } from '../../ondevice/testError.ts'
import { DETECT_MAX_EDGE } from '../../runtime/hostCameraGeometry.ts'
import { getDetectPack } from './packs.ts'
import { loadOnDeviceDetectPrefs } from './prefs.ts'
import {
  DETECT_ONDEVICE_FACE_ID,
  DETECT_ONDEVICE_OBJECT_ID,
  type DetectKind,
  packIdForDetectKind,
} from './ids.ts'

export const DETECT_ONDEVICE_NATIVE_EVENT = 'sepzok-detect-ondevice-native'
export { DETECT_MAX_EDGE }
export type { DetectKind }

export type DetectBox = {
  kind: DetectKind
  label: string
  score: number
  x: number
  y: number
  w: number
  h: number
}

export type DetectResult = {
  boxes: DetectBox[]
  cancelled?: boolean
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    code?: string
    detail?: string
    started?: boolean
    requestId?: string
    available?: boolean
    packs?: unknown
    boxes?: unknown
    dropped?: boolean
  }
}

export type DetectOnDeviceNativeEvent = {
  event: 'progress' | 'done' | 'error' | 'cancelled' | 'status'
  phase?: 'done' | 'error' | 'cancelled'
  requestId?: string
  packId?: string
  received?: number
  total?: number
  error?: string
  code?: string
  detail?: string
  boxes?: DetectBox[]
}

export function canUseOnDeviceDetect(): boolean {
  return onDeviceLocalToolsEnabled() && hasNativeHostRpc('detectRpc')
}

export function callDetectRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('detectRpc', method, JSON.stringify(body))
  if (raw == null) {
    return {
      ok: false,
      status: 501,
      body: { error: 'detectRpc unavailable', code: 'need_installed' },
    }
  }
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope', code: 'detect_internal' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed', code: 'detect_internal' } }
  }
}

export class OnDeviceDetectError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(message: string, code = 'ondevice_detect', detail?: string) {
    super(message)
    this.name = 'OnDeviceDetectError'
    this.code = code
    if (detail) this.detail = detail
  }
}

function throwFrom(env: RpcEnvelope): never {
  const parsed = parseOnDeviceBridgeError(
    env.body,
    t('settings.ondevice.downloadFailed'),
    'ondevice_detect',
  )
  throw new OnDeviceDetectError(parsed.message, parsed.code, parsed.detail)
}

export function startOnDeviceDetectDownload(packId: string): void {
  const env = callDetectRpc('downloadAndReady', { packId })
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceDetectDownload(packId: string): void {
  const env = callDetectRpc('cancelDownload', { packId })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceDetectPack(packId: string): void {
  const env = callDetectRpc('remove', { packId })
  if (!env.ok) throwFrom(env)
}

export function listOnDeviceDetectPacksFromNative(): string[] {
  if (!canUseOnDeviceDetect()) return []
  const env = callDetectRpc('available')
  if (!env.ok) return []
  const packs = env.body.packs
  return Array.isArray(packs)
    ? packs.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : []
}

export function normalizeDetectSource(source: unknown): 'camera' | 'album' {
  if (source === 'camera' || source === 'album') return source
  throw new OnDeviceDetectError('请从相册或相机选一张图。', 'source_unsupported')
}

export function normalizeDetectKinds(kinds: unknown, installed: string[]): DetectKind[] {
  const raw = Array.isArray(kinds) ? kinds : []
  const explicit = raw.filter((k): k is DetectKind => k === 'face' || k === 'object')
  if (explicit.length) {
    for (const kind of explicit) {
      const packId = packIdForDetectKind(kind)
      if (!installed.includes(packId) || !getDetectPack(packId)) {
        throw new OnDeviceDetectError(
          t('settings.ondeviceDetect.needEngine'),
          'need_engine',
        )
      }
    }
    return [...new Set(explicit)]
  }
  const fallback: DetectKind[] = []
  if (installed.includes(DETECT_ONDEVICE_FACE_ID)) fallback.push('face')
  if (installed.includes(DETECT_ONDEVICE_OBJECT_ID)) fallback.push('object')
  if (!fallback.length) {
    throw new OnDeviceDetectError(t('settings.ondeviceDetect.needEngine'), 'need_engine')
  }
  return fallback
}

export function resolveInstalledDetectPackIds(): string[] {
  const prefs = loadOnDeviceDetectPrefs()
  const native = listOnDeviceDetectPacksFromNative()
  return [...new Set([...prefs.installedPackIds, ...native])].filter((id) => Boolean(getDetectPack(id)))
}

function parseBoxes(raw: unknown): DetectBox[] {
  if (!Array.isArray(raw)) return []
  const out: DetectBox[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const kind = row.kind === 'object' ? 'object' : row.kind === 'face' ? 'face' : null
    if (!kind) continue
    const x = typeof row.x === 'number' ? row.x : 0
    const y = typeof row.y === 'number' ? row.y : 0
    const w = typeof row.w === 'number' ? row.w : 0
    const h = typeof row.h === 'number' ? row.h : 0
    out.push({
      kind,
      label: typeof row.label === 'string' ? row.label : kind,
      score: typeof row.score === 'number' ? row.score : 0,
      x,
      y,
      w,
      h,
    })
  }
  return out
}

export async function detectOnDeviceStill(input: {
  source: unknown
  kinds?: unknown
}): Promise<DetectResult> {
  if (!canUseOnDeviceDetect()) {
    throw new OnDeviceDetectError(t('settings.ondeviceDetect.needInstalled'), 'need_installed')
  }
  const source = normalizeDetectSource(input.source)
  const kinds = normalizeDetectKinds(input.kinds, resolveInstalledDetectPackIds())
  const started = callDetectRpc('detectAsync', { source, kinds })
  if (!started.ok) throwFrom(started)
  if (started.body.started !== true) {
    throw new OnDeviceDetectError(t('settings.ondeviceDetect.needInstalled'), 'detect_internal')
  }
  const requestId =
    typeof started.body.requestId === 'string' ? started.body.requestId : ''
  return waitForDetectJob(requestId)
}

export function detectOnDeviceFrame(input: {
  kinds: DetectKind[]
  width: number
  height: number
  rgba: string
}): DetectResult | { dropped: true; boxes: DetectBox[] } {
  if (!canUseOnDeviceDetect()) {
    throw new OnDeviceDetectError(t('settings.ondeviceDetect.needInstalled'), 'need_installed')
  }
  if (Math.max(input.width, input.height) > DETECT_MAX_EDGE) {
    return { dropped: true, boxes: [] }
  }
  const env = callDetectRpc('detectFrame', {
    kinds: input.kinds,
    width: input.width,
    height: input.height,
    rgba: input.rgba,
  })
  if (!env.ok) {
    if (env.body.code === 'detect_busy') return { dropped: true, boxes: [] }
    throwFrom(env)
  }
  if (env.body.dropped === true) return { dropped: true, boxes: [] }
  return { boxes: parseBoxes(env.body.boxes) }
}

function waitForDetectJob(requestId: string): Promise<DetectResult> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeOnDeviceDetectNative((ev) => {
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.event === 'done' || ev.phase === 'done') {
        unsub()
        resolve({ boxes: parseBoxes(ev.boxes) })
        return
      }
      if (ev.event === 'cancelled' || ev.phase === 'cancelled') {
        unsub()
        resolve({ boxes: [], cancelled: true })
        return
      }
      if (ev.event === 'error' || ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(
          ev,
          t('settings.ondevice.loadFailed'),
          'ondevice_detect',
        )
        reject(new OnDeviceDetectError(parsed.message, parsed.code, parsed.detail))
      }
    })
  })
}

export function subscribeOnDeviceDetectNative(
  onEvent: (ev: DetectOnDeviceNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<DetectOnDeviceNativeEvent>).detail
    if (!detail || typeof detail !== 'object') return
    onEvent(detail)
  }
  return addHostCustomEventListener(DETECT_ONDEVICE_NATIVE_EVENT, handler)
}
