/**
 * Shipping builds that omit the on-device text-recognition engine resolve here.
 */
import { t } from '../../i18n/runtime.ts'
import { OCR_ENGINE_PACK_ID, isOcrEnginePackId } from './engine.ts'

export const OCR_ONDEVICE_NATIVE_EVENT = 'sepzok-ocr-ondevice-native'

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

function missing(): never {
  throw new OnDeviceOcrError(t('settings.ondeviceOcr.needEngine'), 'need_engine')
}

export function canUseOnDeviceOcr(): boolean {
  return false
}

export function callOcrRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): { ok: false; status: number; body: Record<string, unknown> } {
  return { ok: false, status: 501, body: { error: 'ocrRpc unavailable' } }
}

export function startOnDeviceOcrDownload(_packId: string): void {
  missing()
}

export function cancelOnDeviceOcrDownload(_packId: string): void {
  missing()
}

export function removeOnDeviceOcrPack(_packId: string): void {
  missing()
}

export function readOnDeviceOcrEngineStatus(): null {
  return null
}

export function startOnDeviceOcrEngineDownload(): void {
  missing()
}

export function cancelOnDeviceOcrEngineDownload(): void {
  missing()
}

export function removeOnDeviceOcrEngine(): void {
  missing()
}

export { OCR_ENGINE_PACK_ID, isOcrEnginePackId }

export function readOnDeviceOcrRuntimeStatus(): null {
  return null
}

export function listOnDeviceOcrPacksFromNative(): string[] {
  return []
}

export function resolveOnDeviceOcrPackId(_inputPackId?: string): string {
  missing()
}

export function normalizeOcrSource(source: unknown): 'camera' | 'album' {
  if (source === 'camera' || source === 'album') return source
  throw new OnDeviceOcrError('请从相册或相机选一张图。', 'source_unsupported')
}

export async function recognizeOnDeviceOcr(_input: unknown): Promise<never> {
  missing()
}

export function subscribeOnDeviceOcrNative(_listener: (event: { event: string; packId?: string }) => void): () => void {
  return () => {}
}
