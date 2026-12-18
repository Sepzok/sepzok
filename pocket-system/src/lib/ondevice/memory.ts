/**
 * Android on-device memory policy via pluginCall('ondevice-base', 'memory/…')
 * on the injected object. Extracting the function breaks WebView.
 */
import { hostToken } from '../pluginRoleCall.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../nativeHostBridge.ts'
import { t } from '../i18n/runtime.ts'
import type { OnDeviceMemoryPrefs } from './memoryPrefs.ts'

export const ONDEVICE_MEMORY_STATUS_EVENT = 'pocket-ondevice-memory-status'

export type OnDeviceMemoryPolicy = OnDeviceMemoryPrefs

export type OnDeviceMemoryStatus = {
  policy: OnDeviceMemoryPolicy
  loadedLlmModelId: string
  loadedAsrPackId: string
  loadedTtsPackId: string
  loadedImagePackId: string
  speechEngineInstalled: boolean
  totalRamMb: number
  availMb: number
  processPssMb: number
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    code?: string
    policy?: Record<string, unknown>
    loadedLlmModelId?: string
    loadedAsrPackId?: string
    loadedTtsPackId?: string
    loadedImagePackId?: string
    speechEngineInstalled?: boolean
    totalRamMb?: number
    availMb?: number
    releasedLlm?: boolean
    releasedAsr?: boolean
    releasedTts?: boolean
    logs?: unknown
    cleared?: boolean
  }
}

export function canUseOnDeviceMemoryBridge(): boolean {
  return hasNativeHostRpc('onDeviceMemoryRpc')
}

export function callOnDeviceMemoryRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('onDeviceMemoryRpc', method, JSON.stringify(body))
  if (raw == null) {
    return { ok: false, status: 501, body: { error: 'onDeviceMemoryRpc unavailable' } }
  }
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

export class OnDeviceMemoryError extends Error {
  readonly code: string
  constructor(message: string, code = 'ondevice_memory') {
    super(message)
    this.name = 'OnDeviceMemoryError'
    this.code = code
  }
}

function throwFrom(env: RpcEnvelope): never {
  const message =
    typeof env.body.error === 'string' && env.body.error
      ? env.body.error
      : t('settings.ondeviceMemory.actionFailed')
  throw new OnDeviceMemoryError(
    message,
    typeof env.body.code === 'string' ? env.body.code : 'ondevice_memory',
  )
}

function readProcessPssMb(): number {
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  try {
    let raw: string | undefined
    if (android && typeof android.memoryInfo === 'function') {
      raw = android.memoryInfo(hostToken())
    } else if (ios && typeof ios.memoryInfo === 'function') {
      raw = ios.memoryInfo(hostToken())
    }
    if (typeof raw !== 'string' || !raw.trim()) return -1
    const parsed = JSON.parse(raw) as { pssMB?: number }
    return typeof parsed.pssMB === 'number' ? parsed.pssMB : -1
  } catch {
    return -1
  }
}

function parsePolicy(raw: Record<string, unknown> | undefined): OnDeviceMemoryPolicy {
  return {
    lazyLoadLlm: raw?.lazyLoadLlm !== false,
    autoUnloadOnBackground: raw?.autoUnloadOnBackground !== false,
    autoUnloadOnLowMemory: raw?.autoUnloadOnLowMemory !== false,
  }
}

export function syncOnDeviceMemoryPolicy(prefs: OnDeviceMemoryPrefs): void {
  if (!canUseOnDeviceMemoryBridge()) return
  const env = callOnDeviceMemoryRpc('syncPolicy', prefs)
  if (!env.ok) throwFrom(env)
}

export function readOnDeviceMemoryStatus(): OnDeviceMemoryStatus | null {
  if (!canUseOnDeviceMemoryBridge()) return null
  const env = callOnDeviceMemoryRpc('status')
  if (!env.ok) return null
  const body = env.body
  return {
    policy: parsePolicy(body.policy as Record<string, unknown> | undefined),
    loadedLlmModelId:
      typeof body.loadedLlmModelId === 'string' ? body.loadedLlmModelId : '',
    loadedAsrPackId:
      typeof body.loadedAsrPackId === 'string' ? body.loadedAsrPackId : '',
    loadedTtsPackId:
      typeof body.loadedTtsPackId === 'string' ? body.loadedTtsPackId : '',
    loadedImagePackId:
      typeof body.loadedImagePackId === 'string' ? body.loadedImagePackId : '',
    speechEngineInstalled: Boolean(body.speechEngineInstalled),
    totalRamMb: Number(body.totalRamMb) || 0,
    availMb: Number(body.availMb) || 0,
    processPssMb: readProcessPssMb(),
  }
}

export type OnDeviceMemoryReleaseTarget = {
  all?: boolean
  llm?: boolean
  speechAll?: boolean
  speechAsr?: boolean
  speechTts?: boolean
  image?: boolean
}

export function releaseOnDeviceMemory(
  target: OnDeviceMemoryReleaseTarget,
): OnDeviceMemoryStatus | null {
  if (!canUseOnDeviceMemoryBridge()) {
    throw new OnDeviceMemoryError(t('settings.ondeviceMemory.androidOnly'), 'not_android')
  }
  const env = callOnDeviceMemoryRpc('release', target)
  if (!env.ok) throwFrom(env)
  emitMemoryStatusChanged()
  return readOnDeviceMemoryStatus()
}

export function emitMemoryStatusChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ONDEVICE_MEMORY_STATUS_EVENT))
}

export function hasLoadedOnDeviceModels(status: OnDeviceMemoryStatus | null): boolean {
  if (!status) return false
  return Boolean(
    status.loadedLlmModelId ||
      status.loadedAsrPackId ||
      status.loadedTtsPackId ||
      status.loadedImagePackId,
  )
}
