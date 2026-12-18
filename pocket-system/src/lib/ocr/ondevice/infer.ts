/**
 * Android on-device OCR via SepzokAndroid.ocrRpc.
 * Must call as bridge.ocrRpc(...) — extracted fn breaks WebView.
 */
import { onDeviceLocalToolsEnabled } from '../../distribution/mode.ts'
// Leaf module. The hostCapabilityMesh barrel is still initializing when this file loads.
import { registerLocalHostSlotProbe } from '../../meshBridge.ts'
import { callHostCapability, resolveMineSlot } from '../../meshBridge.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../../bridgeChannel.ts'
import { t } from '../../i18n/runtime.ts'
import { parseOnDeviceBridgeError } from '../../ondevice/testError.ts'
import { getOcrPack } from './packs.ts'
import { loadOnDeviceOcrPrefs } from './prefs.ts'
import {
  OCR_ENGINE_PACK_ID,
  type OcrEngineStatus,
  isOcrEnginePackId,
} from './engine.ts'

export const OCR_ONDEVICE_NATIVE_EVENT = 'sepzok-ocr-ondevice-native'

export type OcrOnDeviceNativeEvent = {
  event: 'progress' | 'done' | 'error' | 'cancelled' | 'status'
  phase?: 'done' | 'error' | 'cancelled'
  requestId?: string
  packId?: string
  received?: number
  total?: number
  error?: string
  code?: string
  detail?: string
  text?: string
  blocks?: OcrBlock[]
  engineLinked?: boolean
  engineInstalled?: boolean
}

export type OcrBlock = {
  text: string
  score: number
  box: number[]
}

export type OcrRecognizeResult = {
  text: string
  blocks: OcrBlock[]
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
    engineLinked?: boolean
    engineInstalled?: boolean
    linked?: boolean
    installed?: boolean
    version?: string
    abi?: string
    bytes?: number
  }
}

export type OcrOnDeviceRuntimeStatus = {
  installedPackIds: string[]
  engineLinked: boolean
  engineInstalled: boolean
  available: boolean
}

export function canUseOnDeviceOcr(): boolean {
  return onDeviceLocalToolsEnabled() && hasNativeHostRpc('ocrRpc')
}

function callLocalOcrRpc(
  method: string,
  body: Record<string, unknown>,
): RpcEnvelope | null {
  const raw = invokeNativeHostRpc('ocrRpc', method, JSON.stringify(body))
  if (raw == null) return null
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope', code: 'ocr_internal' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed', code: 'ocr_internal' } }
  }
}

function isLocalOcrTrulyReady(): boolean {
  const env = callLocalOcrRpc('status', {})
  if (!env || !env.ok) return false
  if (env.body.engineLinked === false) return false
  return true
}


/** This device only. Recognize that may use a mine peer goes through `recognizeOcr`. */
export function callOcrRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  return (
    callLocalOcrRpc(method, body) ?? {
      ok: false,
      status: 501,
      body: { error: 'ocrRpc unavailable' },
    }
  )
}

registerLocalHostSlotProbe('vision.ocr', isLocalOcrTrulyReady)

export class OnDeviceOcrError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(message: string, code = 'ondevice_ocr', detail?: string) {
    super(message)
    this.name = 'OnDeviceOcrError'
    this.code = code
    if (detail) this.detail = detail
  }
}

function throwFrom(env: RpcEnvelope): never {
  const parsed = parseOnDeviceBridgeError(
    env.body,
    t('settings.ondevice.downloadFailed'),
    'ondevice_ocr',
  )
  throw new OnDeviceOcrError(parsed.message, parsed.code, parsed.detail)
}

export function startOnDeviceOcrDownload(packId: string): void {
  const env = callOcrRpc('downloadAndReady', { packId })
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceOcrDownload(packId: string): void {
  const env = callOcrRpc('cancelDownload', { packId })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceOcrPack(packId: string): void {
  const env = callOcrRpc('remove', { packId })
  if (!env.ok) throwFrom(env)
}

function parseOcrRuntimeStatus(body: Record<string, unknown>): OcrOnDeviceRuntimeStatus {
  const packs = body.packs
  return {
    installedPackIds: Array.isArray(packs)
      ? packs.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [],
    engineLinked: Boolean(body.engineLinked),
    engineInstalled: Boolean(body.engineInstalled),
    available: Boolean(body.available),
  }
}

export function readOnDeviceOcrEngineStatus(): OcrEngineStatus | null {
  if (!canUseOnDeviceOcr()) return null
  const env = callOcrRpc('engine')
  if (!env.ok) return null
  return {
    linked: Boolean(env.body.linked),
    installed: Boolean(env.body.installed),
    version: typeof env.body.version === 'string' ? env.body.version : '',
    abi: typeof env.body.abi === 'string' ? env.body.abi : '',
    available: Boolean(env.body.available),
    bytes: typeof env.body.bytes === 'number' ? env.body.bytes : 0,
  }
}

export function startOnDeviceOcrEngineDownload(): void {
  if (!canUseOnDeviceOcr()) {
    throw new OnDeviceOcrError(t('settings.ondeviceOcr.needInstalled'), 'need_installed')
  }
  const env = callOcrRpc('downloadEngine')
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceOcrEngineDownload(): void {
  if (!canUseOnDeviceOcr()) {
    throw new OnDeviceOcrError(t('settings.ondeviceOcr.needInstalled'), 'need_installed')
  }
  const env = callOcrRpc('cancelEngineDownload')
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceOcrEngine(): void {
  if (!canUseOnDeviceOcr()) {
    throw new OnDeviceOcrError(t('settings.ondeviceOcr.needInstalled'), 'need_installed')
  }
  const env = callOcrRpc('removeEngine')
  if (!env.ok) throwFrom(env)
}

export { OCR_ENGINE_PACK_ID, isOcrEnginePackId }

export function readOnDeviceOcrRuntimeStatus(): OcrOnDeviceRuntimeStatus | null {
  if (!canUseOnDeviceOcr()) return null
  const env = callOcrRpc('available')
  if (!env.ok) return null
  return parseOcrRuntimeStatus(env.body)
}

export function listOnDeviceOcrPacksFromNative(): string[] {
  return readOnDeviceOcrRuntimeStatus()?.installedPackIds ?? []
}

export function resolveOnDeviceOcrPackId(inputPackId?: string): string {
  const requested = typeof inputPackId === 'string' ? inputPackId.trim() : ''
  if (requested && !getOcrPack(requested)) {
    throw new OnDeviceOcrError('没有这个识别模型。', 'unknown_pack')
  }
  const prefs = loadOnDeviceOcrPrefs()
  const packId = requested || prefs.activePackId
  if (!packId) {
    throw new OnDeviceOcrError(
      prefs.installedPackIds.length
        ? t('settings.ondeviceOcr.needEnabled')
        : t('settings.ondeviceOcr.needEngine'),
      prefs.installedPackIds.length ? 'need_enabled' : 'need_engine',
    )
  }
  if (packId !== prefs.activePackId) {
    throw new OnDeviceOcrError(t('settings.ondeviceOcr.needEnabled'), 'need_enabled')
  }
  if (!prefs.installedPackIds.includes(packId)) {
    throw new OnDeviceOcrError(t('settings.ondeviceOcr.needEngine'), 'need_engine')
  }
  return packId
}

export type OcrRecognizeSource = 'camera' | 'album'

export function normalizeOcrSource(source: unknown): OcrRecognizeSource {
  if (source === 'camera' || source === 'album') return source
  throw new OnDeviceOcrError('请从相册或相机选一张图。', 'source_unsupported')
}

function parseBlocks(raw: unknown): OcrBlock[] {
  if (!Array.isArray(raw)) return []
  const out: OcrBlock[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const text = typeof row.text === 'string' ? row.text : ''
    const score = typeof row.score === 'number' ? row.score : 0
    const box = Array.isArray(row.box)
      ? row.box.filter((n): n is number => typeof n === 'number')
      : []
    out.push({ text, score, box })
  }
  return out
}

export async function recognizeOnDeviceOcr(input: {
  source: unknown
  packId?: string
}): Promise<OcrRecognizeResult & { deviceName?: string }> {
  if (!canUseOnDeviceOcr()) {
    throw new OnDeviceOcrError(t('settings.ondeviceOcr.needInstalled'), 'need_installed')
  }
  const source = normalizeOcrSource(input.source)
  const packId = resolveOnDeviceOcrPackId(
    typeof input.packId === 'string' ? input.packId : undefined,
  )
  const payload = { source, packId }
  const target = await resolveMineSlot('vision.ocr')
  if (target.kind === 'local') {
    const started = callLocalOcrRpc('recognizeAsync', payload)
    if (!started || !started.ok) throwFrom(started ?? { ok: false, status: 501, body: {} })
    if (started.body.started !== true) {
      throw new OnDeviceOcrError(t('settings.ondeviceOcr.needInstalled'), 'ocr_internal')
    }
    const requestId =
      typeof started.body.requestId === 'string' ? started.body.requestId : ''
    const out = await waitForOcrJob(requestId)
    return { ...out, deviceName: target.deviceName }
  }
  const env = await callHostCapability({
    id: 'vision.ocr',
    method: 'recognize',
    body: payload,
    target: target.origin,
  })
  if (!env.ok) throwFrom(env as RpcEnvelope)
  return {
    text: typeof env.body.text === 'string' ? env.body.text : '',
    blocks: parseBlocks(env.body.blocks),
    deviceName: target.deviceName,
  }
}

function waitForOcrJob(requestId: string): Promise<OcrRecognizeResult> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeOnDeviceOcrNative((ev) => {
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.event === 'done' || ev.phase === 'done') {
        unsub()
        resolve({
          text: typeof ev.text === 'string' ? ev.text : '',
          blocks: parseBlocks(ev.blocks),
        })
        return
      }
      if (ev.event === 'cancelled' || ev.phase === 'cancelled') {
        unsub()
        resolve({ text: '', blocks: [] })
        return
      }
      if (ev.event === 'error' || ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(
          ev,
          t('settings.ondevice.loadFailed'),
          'ondevice_ocr',
        )
        reject(new OnDeviceOcrError(parsed.message, parsed.code, parsed.detail))
      }
    })
  })
}

export function subscribeOnDeviceOcrNative(
  onEvent: (ev: OcrOnDeviceNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<OcrOnDeviceNativeEvent>).detail
    if (!detail || typeof detail !== 'object') return
    onEvent(detail)
  }
  return addHostCustomEventListener(OCR_ONDEVICE_NATIVE_EVENT, handler)
}
