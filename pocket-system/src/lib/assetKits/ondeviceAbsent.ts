/**
 * Shipping builds whose channel list omits asset-kits resolve here.
 * Core-kit script URLs stay as written, and the native bridge is not called.
 */
import { t } from '../i18n/runtime.ts'

export const ASSET_KIT_NATIVE_EVENT = 'sepzok-asset-kit-native'

export type AssetKitNativeEvent = {
  event: 'progress' | 'done' | 'error' | 'status'
  packId?: string
  received?: number
  total?: number
  error?: string
  code?: string
  installed?: boolean
  downloading?: boolean
}

export type AssetKitOnDeviceStatus = {
  available: boolean
  installed: boolean
  downloading: boolean
  packId: string
}

export function canUseOnDeviceAssetKit(): boolean {
  return false
}

export function replaceHostedCoreKitUrlsWithNative(html: string): string {
  return html
}

export function applyOnDeviceCoreKitScriptSrcs(html: string): string {
  return html
}

export class OnDeviceAssetKitError extends Error {
  readonly code: string
  constructor(message: string, code = 'ondevice_asset_kit') {
    super(message)
    this.name = 'OnDeviceAssetKitError'
    this.code = code
  }
}

export function readOnDeviceAssetKitStatus(): AssetKitOnDeviceStatus | null {
  return null
}

export function startOnDeviceAssetKitDownload(): void {
  throw new OnDeviceAssetKitError(t('settings.ondevice.downloadFailed'), 'need_installed')
}

export function cancelOnDeviceAssetKitDownload(): void {}

export function removeOnDeviceAssetKitPack(): void {
  throw new OnDeviceAssetKitError(t('settings.ondevice.downloadFailed'), 'need_installed')
}

export function subscribeOnDeviceAssetKitNative(
  _onEvent: (ev: AssetKitNativeEvent) => void,
): () => void {
  return () => {}
}

export async function fetchNativeWebglCoreModule(
  _moduleId: string,
): Promise<{ body: string; sha256: string }> {
  throw new OnDeviceAssetKitError(t('settings.ondevice.downloadFailed'), 'need_installed')
}

export async function ensureOnDeviceWebglCorePack(): Promise<void> {
  throw new OnDeviceAssetKitError(t('settings.ondevice.downloadFailed'), 'need_installed')
}

export async function resolveWebglCoreModuleFromNative(
  _moduleId: string,
): Promise<{ body: string; sha256: string; source: 'remote' }> {
  throw new OnDeviceAssetKitError(t('settings.ondevice.downloadFailed'), 'need_installed')
}

export function queueWebglCoreOnDeviceDownload(): void {}
