/**
 * Shipping builds that omit on-device engines resolve here.
 * Memory policy is not synced and the native bridge is not called.
 */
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

export type OnDeviceMemoryReleaseTarget = {
  all?: boolean
  llm?: boolean
  speechAll?: boolean
  speechAsr?: boolean
  speechTts?: boolean
  image?: boolean
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

export function canUseOnDeviceMemoryBridge(): boolean {
  return false
}

export function callOnDeviceMemoryRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): RpcEnvelope {
  return { ok: false, status: 501, body: { error: 'on-device memory unavailable' } }
}

export class OnDeviceMemoryError extends Error {
  readonly code: string
  constructor(message: string, code = 'ondevice_memory') {
    super(message)
    this.name = 'OnDeviceMemoryError'
    this.code = code
  }
}

export function syncOnDeviceMemoryPolicy(_prefs: OnDeviceMemoryPrefs): void {}

export function readOnDeviceMemoryStatus(): OnDeviceMemoryStatus | null {
  return null
}

export function releaseOnDeviceMemory(
  _target: OnDeviceMemoryReleaseTarget,
): OnDeviceMemoryStatus | null {
  throw new OnDeviceMemoryError(t('settings.ondeviceMemory.androidOnly'), 'not_android')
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
