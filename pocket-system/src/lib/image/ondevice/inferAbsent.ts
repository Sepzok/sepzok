/**
 * Shipping builds that omit the on-device image engine resolve here.
 */
import { t } from '../../i18n/runtime.ts'
import { OnDeviceImageError } from './inferErrors.ts'
import { IMAGE_ENGINE_PACK_ID, isImageEnginePackId } from './engine.ts'

export { OnDeviceImageError } from './inferErrors.ts'
export {
  normalizeOnDeviceImageCfg,
  normalizeOnDeviceImageSeed,
  normalizeOnDeviceImageSize,
  normalizeOnDeviceImageSteps,
} from './genParams.ts'

export const IMAGE_ONDEVICE_NATIVE_EVENT = 'sepzok-image-ondevice-native'

function missing(): never {
  throw new OnDeviceImageError(t('settings.ondeviceImage.needInstalled'), 'need_installed')
}

export function canUseOnDeviceImage(): boolean {
  return false
}

export function callImageRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): { ok: false; status: number; body: Record<string, unknown> } {
  return { ok: false, status: 501, body: { error: 'imageRpc unavailable' } }
}

export function startOnDeviceImageDownload(_packId: string): void {
  missing()
}

export function cancelOnDeviceImageDownload(_packId: string): void {
  missing()
}

export function removeOnDeviceImagePack(_packId: string): void {
  missing()
}

export function readOnDeviceImageEngineStatus(): null {
  return null
}

export function startOnDeviceImageEngineDownload(): void {
  missing()
}

export function cancelOnDeviceImageEngineDownload(): void {
  missing()
}

export function removeOnDeviceImageEngine(): void {
  missing()
}

export { IMAGE_ENGINE_PACK_ID, isImageEnginePackId }

export function readOnDeviceImageRuntimeStatus(): null {
  return null
}

export function listOnDeviceImagePacksFromNative(): string[] {
  return []
}

export function isOnDeviceImageEngineLinked(): boolean {
  return false
}

export function resolveOnDeviceImageGeneratePackId(_inputPackId?: string): string {
  missing()
}

export async function generateOnDeviceImage(_input: unknown): Promise<never> {
  missing()
}

export async function loadOnDeviceImagePack(_packId: string): Promise<never> {
  missing()
}

export function unloadOnDeviceImagePack(_packId: string): never {
  missing()
}

export function subscribeOnDeviceImageNative(_listener: (event: { event: string; packId?: string }) => void): () => void {
  return () => {}
}
