/**
 * Android on-device image generation via SepzokAndroid.pluginCall('ondevice-engine-sdcpp').
 * Call on the injected object — do not extract.
 */
import { onDeviceLocalToolsEnabled } from '../../distribution/mode.ts'
// Leaf module. The hostCapabilityMesh barrel is still initializing when this file loads.
import { registerLocalHostSlotProbe } from '../../meshBridge.ts'
import { callHostCapability, resolveMineSlot } from '../../meshBridge.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../../bridgeChannel.ts'
import { t } from '../../i18n/runtime.ts'
import { getOnDeviceImagePack } from './catalog.ts'
import {
  normalizeOnDeviceImageCfg,
  normalizeOnDeviceImageNegative,
  normalizeOnDeviceImageSeed,
  normalizeOnDeviceImageSize,
  normalizeOnDeviceImageSteps,
} from './genParams.ts'
import { parseOnDeviceBridgeError } from '../../ondevice/testError.ts'
import { OnDeviceImageError } from './inferErrors.ts'
import { loadOnDeviceImagePrefs } from './prefs.ts'
import {
  IMAGE_ENGINE_PACK_ID,
  type ImageEngineStatus,
  isImageEnginePackId,
} from './engine.ts'

export { OnDeviceImageError } from './inferErrors.ts'
export {
  normalizeOnDeviceImageCfg,
  normalizeOnDeviceImageSeed,
  normalizeOnDeviceImageSize,
  normalizeOnDeviceImageSteps,
} from './genParams.ts'

export const IMAGE_ONDEVICE_NATIVE_EVENT = 'sepzok-image-ondevice-native'

export type ImageOnDeviceNativeEvent = {
  event: 'progress' | 'done' | 'error' | 'load' | 'status' | 'generate'
  phase?: 'done' | 'error' | 'step'
  requestId?: string
  packId?: string
  received?: number
  total?: number
  error?: string
  code?: string
  detail?: string
  loadedPackId?: string
  imageBusy?: boolean
  engineLinked?: boolean
  engineInstalled?: boolean
  step?: number
  steps?: number
  pngBase64?: string
  seed?: number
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
    pngBase64?: string
    seed?: number
    engineLinked?: boolean
    loadedPackId?: string
    imageBusy?: boolean
    engineInstalled?: boolean
    linked?: boolean
    installed?: boolean
    version?: string
    abi?: string
    bytes?: number
  }
}

export type ImageOnDeviceRuntimeStatus = {
  installedPackIds: string[]
  loadedPackId: string
  imageBusy: boolean
  engineLinked: boolean
  engineInstalled: boolean
  available: boolean
}

export function canUseOnDeviceImage(): boolean {
  return onDeviceLocalToolsEnabled() && hasNativeHostRpc('imageRpc')
}

function callLocalImageRpc(
  method: string,
  body: Record<string, unknown>,
): RpcEnvelope | null {
  const raw = invokeNativeHostRpc('imageRpc', method, JSON.stringify(body))
  if (raw == null) return null
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope', code: 'image_internal' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed', code: 'image_internal' } }
  }
}

function isLocalImageTrulyReady(): boolean {
  const env = callLocalImageRpc('status', {})
  if (!env || !env.ok) return false
  if (env.body.engineLinked === false) return false
  return true
}


/** This device only. Generate that may use a mine peer goes through the async image entry. */
export function callImageRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  return (
    callLocalImageRpc(method, body) ?? {
      ok: false,
      status: 501,
      body: { error: 'imageRpc unavailable' },
    }
  )
}

registerLocalHostSlotProbe('image.generate', isLocalImageTrulyReady)

function throwFrom(env: RpcEnvelope): never {
  const parsed = parseOnDeviceBridgeError(
    env.body,
    t('settings.ondevice.downloadFailed'),
    'ondevice_image',
  )
  throw new OnDeviceImageError(parsed.message, parsed.code, parsed.detail)
}

export function startOnDeviceImageDownload(packId: string): void {
  const env = callImageRpc('downloadAndReady', { packId })
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceImageDownload(packId: string): void {
  const env = callImageRpc('cancelDownload', { packId })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceImagePack(packId: string): void {
  const env = callImageRpc('remove', { packId })
  if (!env.ok) throwFrom(env)
}

function parseImageRuntimeStatus(
  body: Record<string, unknown>,
): ImageOnDeviceRuntimeStatus {
  const packs = body.packs
  return {
    installedPackIds: Array.isArray(packs)
      ? packs.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [],
    loadedPackId: typeof body.loadedPackId === 'string' ? body.loadedPackId : '',
    imageBusy: Boolean(body.imageBusy),
    engineLinked: Boolean(body.engineLinked),
    engineInstalled: Boolean(body.engineInstalled),
    available: Boolean(body.available),
  }
}

export function readOnDeviceImageEngineStatus(): ImageEngineStatus | null {
  if (!canUseOnDeviceImage()) return null
  const env = callImageRpc('engine')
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

export function startOnDeviceImageEngineDownload(): void {
  if (!canUseOnDeviceImage()) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needInstalled'), 'need_installed')
  }
  const env = callImageRpc('downloadEngine')
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceImageEngineDownload(): void {
  if (!canUseOnDeviceImage()) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needInstalled'), 'need_installed')
  }
  const env = callImageRpc('cancelEngineDownload')
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceImageEngine(): void {
  if (!canUseOnDeviceImage()) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needInstalled'), 'need_installed')
  }
  const env = callImageRpc('removeEngine')
  if (!env.ok) throwFrom(env)
}

export { IMAGE_ENGINE_PACK_ID, isImageEnginePackId }

export function readOnDeviceImageRuntimeStatus(): ImageOnDeviceRuntimeStatus | null {
  if (!canUseOnDeviceImage()) return null
  const env = callImageRpc('available')
  if (!env.ok) return null
  return parseImageRuntimeStatus(env.body)
}

export function listOnDeviceImagePacksFromNative(): string[] {
  return readOnDeviceImageRuntimeStatus()?.installedPackIds ?? []
}

export function isOnDeviceImageEngineLinked(): boolean {
  if (!canUseOnDeviceImage()) return false
  const env = callImageRpc('available')
  return Boolean(env.ok && env.body.engineLinked)
}

export function resolveOnDeviceImageGeneratePackId(inputPackId?: string): string {
  const requested = typeof inputPackId === 'string' ? inputPackId.trim() : ''
  if (requested && !getOnDeviceImagePack(requested)) {
    throw new OnDeviceImageError('没有这个出图模型。', 'unknown_pack')
  }
  const prefs = loadOnDeviceImagePrefs()
  const packId = requested || prefs.activePackId
  if (!packId) {
    throw new OnDeviceImageError(
      prefs.installedPackIds.length
        ? t('settings.ondeviceImage.needEnabled')
        : t('settings.ondeviceImage.needEngine'),
      prefs.installedPackIds.length ? 'need_enabled' : 'need_engine',
    )
  }
  if (packId !== prefs.activePackId) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needEnabled'), 'need_enabled')
  }
  if (!prefs.installedPackIds.includes(packId)) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needEngine'), 'need_engine')
  }
  return packId
}

export type OnDeviceImageStep = {
  step: number
  steps: number
  pngBase64?: string
}

export async function generateOnDeviceImage(input: {
  prompt: string
  size?: unknown
  packId?: string
  steps?: unknown
  cfg?: unknown
  seed?: unknown
  negativePrompt?: string
  onStep?: (step: OnDeviceImageStep) => void
}): Promise<{ pngBase64: string; seed: number; deviceName?: string }> {
  const prompt = String(input.prompt || '').trim()
  if (!prompt) {
    throw new OnDeviceImageError('请写要画的内容', 'empty_prompt')
  }
  if (!canUseOnDeviceImage()) {
    throw new OnDeviceImageError(
      t('settings.ondeviceImage.needInstalled'),
      'need_installed',
    )
  }
  const size = normalizeOnDeviceImageSize(input.size ?? 512)
  const steps = normalizeOnDeviceImageSteps(input.steps)
  const cfg = normalizeOnDeviceImageCfg(input.cfg)
  const seed = normalizeOnDeviceImageSeed(input.seed)
  const negativePrompt = normalizeOnDeviceImageNegative(input.negativePrompt)
  const packId = resolveOnDeviceImageGeneratePackId(
    typeof input.packId === 'string' ? input.packId : undefined,
  )
  const { autoStartOnDeviceImagePack, noteImagePackUsed } = await import('./autostart.ts')
  await autoStartOnDeviceImagePack(packId)
  noteImagePackUsed(packId)
  const payload = {
    prompt,
    size,
    packId,
    steps,
    cfg,
    seed,
    negativePrompt,
  }
  const target = await resolveMineSlot('image.generate')
  if (target.kind === 'peer') {
    const env = await callHostCapability({
      id: 'image.generate',
      method: 'generate',
      body: payload,
      target: target.origin,
    })
    if (!env.ok) throwFrom(env as RpcEnvelope)
    const { readDeliveredBlob } = await import('../../meshBridge.ts')
    const png = (await readDeliveredBlob(env.body, 'pngBase64')).trim()
    if (!png) {
      throw new OnDeviceImageError('本机出图没有返回图片', 'generate_empty')
    }
    const used =
      typeof env.body.seed === 'number' && Number.isFinite(env.body.seed)
        ? env.body.seed
        : seed
    return { pngBase64: png, seed: used, deviceName: target.deviceName }
  }
  const started = callLocalImageRpc('generateAsync', payload)
  if (!started || !started.ok) throwFrom(started ?? { ok: false, status: 501, body: {} })
  if (started.body.started !== true) {
    throw new OnDeviceImageError('本机出图没有开始', 'generate_empty')
  }
  const requestId =
    typeof started.body.requestId === 'string' ? started.body.requestId : ''
  const out = await waitForImageJob(
    requestId,
    'generate',
    (ev) => {
      const png = typeof ev.pngBase64 === 'string' ? ev.pngBase64.trim() : ''
      if (!png) {
        throw new OnDeviceImageError('本机出图没有返回图片', 'generate_empty')
      }
      const used =
        typeof ev.seed === 'number' && Number.isFinite(ev.seed) ? ev.seed : seed
      return { pngBase64: png, seed: used }
    },
    input.onStep,
  )
  return { ...out, deviceName: target.deviceName }
}

export async function loadOnDeviceImagePack(
  packId: string,
): Promise<ImageOnDeviceRuntimeStatus> {
  if (!canUseOnDeviceImage()) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needInstalled'), 'need_installed')
  }
  if (!getOnDeviceImagePack(packId)) {
    throw new OnDeviceImageError('没有这个出图模型。', 'unknown_pack')
  }
  const started = callImageRpc('loadAsync', { packId })
  if (started.ok && started.body.started === true) {
    const requestId =
      typeof started.body.requestId === 'string' ? started.body.requestId : ''
    return waitForImageJob(requestId, 'load', (ev) =>
      parseImageRuntimeStatus(ev as unknown as Record<string, unknown>),
    )
  }
  const env = callImageRpc('load', { packId })
  if (!env.ok) throwFrom(env)
  return parseImageRuntimeStatus(env.body)
}

export function unloadOnDeviceImagePack(packId: string): ImageOnDeviceRuntimeStatus {
  if (!canUseOnDeviceImage()) {
    throw new OnDeviceImageError(t('settings.ondeviceImage.needInstalled'), 'need_installed')
  }
  const env = callImageRpc('unload', { packId })
  if (!env.ok) throwFrom(env)
  return parseImageRuntimeStatus(env.body)
}

function waitForImageJob<T>(
  requestId: string,
  event: 'load' | 'generate',
  onDone: (ev: ImageOnDeviceNativeEvent) => T,
  onStep?: (step: OnDeviceImageStep) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeOnDeviceImageNative((ev) => {
      if (ev.event !== event) return
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.phase === 'step') {
        const png = typeof ev.pngBase64 === 'string' ? ev.pngBase64.trim() : ''
        onStep?.({
          step: Number(ev.step) || 0,
          steps: Number(ev.steps) || 0,
          pngBase64: png || undefined,
        })
        return
      }
      if (ev.phase === 'done') {
        unsub()
        try {
          resolve(onDone(ev))
        } catch (err) {
          reject(err)
        }
        return
      }
      if (ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(
          ev,
          t('settings.ondevice.loadFailed'),
          'ondevice_image',
        )
        reject(new OnDeviceImageError(parsed.message, parsed.code, parsed.detail))
      }
    })
  })
}

export function subscribeOnDeviceImageNative(
  onEvent: (ev: ImageOnDeviceNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<ImageOnDeviceNativeEvent>).detail
    if (!detail || typeof detail !== 'object') return
    onEvent(detail)
  }
  return addHostCustomEventListener(IMAGE_ONDEVICE_NATIVE_EVENT, handler)
}
