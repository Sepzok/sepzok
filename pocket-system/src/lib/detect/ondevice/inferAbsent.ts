/**
 * Shipping builds that omit the on-device detection engine resolve here.
 */
import { t } from '../../i18n/runtime.ts'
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

function missing(): never {
  throw new OnDeviceDetectError(t('settings.ondeviceDetect.needEngine'), 'need_engine')
}

export function canUseOnDeviceDetect(): boolean {
  return false
}

export function callDetectRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): { ok: false; status: number; body: Record<string, unknown> } {
  return { ok: false, status: 501, body: { error: 'detectRpc unavailable' } }
}

export function startOnDeviceDetectDownload(_packId: string): void {
  missing()
}

export function cancelOnDeviceDetectDownload(_packId: string): void {
  missing()
}

export function removeOnDeviceDetectPack(_packId: string): void {
  missing()
}

export function listOnDeviceDetectPacksFromNative(): string[] {
  return []
}

export function normalizeDetectSource(source: unknown): 'camera' | 'album' {
  if (source === 'camera' || source === 'album') return source
  throw new OnDeviceDetectError('请从相册或相机选一张图。', 'source_unsupported')
}

export function normalizeDetectKinds(kinds: unknown, installed: string[]): DetectKind[] {
  const raw = Array.isArray(kinds) ? kinds : []
  const explicit = raw.filter((kind): kind is DetectKind => kind === 'face' || kind === 'object')
  if (explicit.length) {
    for (const kind of explicit) {
      const packId = packIdForDetectKind(kind)
      if (!installed.includes(packId) || !getDetectPack(packId)) {
        throw new OnDeviceDetectError(t('settings.ondeviceDetect.needEngine'), 'need_engine')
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
  return [...new Set(prefs.installedPackIds)].filter((id) => Boolean(getDetectPack(id)))
}

export async function detectOnDeviceStill(_input: unknown): Promise<never> {
  missing()
}

export function detectOnDeviceFrame(_input: unknown): never {
  missing()
}

export function subscribeOnDeviceDetectNative(_listener: (event: { event: string; packId?: string }) => void): () => void {
  return () => {}
}
