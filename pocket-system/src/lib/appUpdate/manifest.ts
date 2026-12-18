import type { AppUpdateManifest } from './types.ts'
import { t } from '../i18n/runtime.ts'

function optionalWhole(
  value: unknown,
): { ok: true; value: number | undefined } | { ok: false } {
  if (value == null) return { ok: true, value: undefined }
  if (typeof value !== 'number' || !Number.isInteger(value)) return { ok: false }
  return { ok: true, value }
}

export type ManifestUrlValidation =
  | { ok: true; url: string }
  | { ok: false; error: string }

const SHA256_HEX = /^[0-9a-f]{64}$/

/** Empty means disabled. Non-empty must be https absolute URL. */
export function validateManifestUrl(raw: string): ManifestUrlValidation {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: true, url: '' }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: t('errors.appUpdate.manifestUrlInvalid') }
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: t('errors.appUpdate.manifestUrlMustHttps') }
  }
  if (!parsed.hostname) {
    return { ok: false, error: t('errors.appUpdate.manifestUrlMissingHost') }
  }
  return { ok: true, url: parsed.toString() }
}

export function isUpdateAvailable(
  localVersionCode: number,
  remoteVersionCode: number,
): boolean {
  if (!Number.isFinite(localVersionCode) || !Number.isFinite(remoteVersionCode)) {
    return false
  }
  return remoteVersionCode > localVersionCode
}

/**
 * Parse / validate latest.json shape (SPA-side contract checks; native also validates).
 */
export function parseAppUpdateManifest(raw: unknown):
  | { ok: true; manifest: AppUpdateManifest }
  | { ok: false; error: string } {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: t('errors.appUpdate.manifestNotObject') }
  }
  const o = raw as Record<string, unknown>
  const versionCode = Number(o.versionCode)
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    return { ok: false, error: t('errors.appUpdate.manifestInvalidVersionCode') }
  }
  const versionName =
    typeof o.versionName === 'string' ? o.versionName.trim() : ''
  if (!versionName) {
    return { ok: false, error: t('errors.appUpdate.manifestMissingVersionName') }
  }
  const apkUrlRaw = typeof o.apkUrl === 'string' ? o.apkUrl.trim() : ''
  if (!apkUrlRaw) {
    return { ok: false, error: t('errors.appUpdate.manifestMissingApkUrl') }
  }
  let apkParsed: URL
  try {
    apkParsed = new URL(apkUrlRaw)
  } catch {
    return { ok: false, error: t('errors.appUpdate.apkUrlInvalid') }
  }
  if (apkParsed.protocol !== 'https:') {
    return { ok: false, error: t('errors.appUpdate.apkUrlMustHttps') }
  }
  const sha256 =
    typeof o.sha256 === 'string' ? o.sha256.trim().toLowerCase() : ''
  if (!SHA256_HEX.test(sha256)) {
    return { ok: false, error: t('errors.appUpdate.manifestInvalidSha256') }
  }
  const rollout = optionalWhole('rollout' in o ? o.rollout : undefined)
  if (!rollout.ok || (rollout.value != null && (rollout.value < 0 || rollout.value > 100))) {
    return { ok: false, error: t('errors.appUpdate.manifestInvalidRollout') }
  }
  const minVersionCode = optionalWhole(
    'minVersionCode' in o ? o.minVersionCode : undefined,
  )
  if (
    !minVersionCode.ok ||
    (minVersionCode.value != null && minVersionCode.value < 1)
  ) {
    return { ok: false, error: t('errors.appUpdate.manifestInvalidMinVersionCode') }
  }
  let revoked: number[] | undefined
  if ('revoked' in o && o.revoked != null) {
    if (!Array.isArray(o.revoked)) {
      return { ok: false, error: t('errors.appUpdate.manifestInvalidRevoked') }
    }
    revoked = []
    for (const item of o.revoked) {
      if (typeof item !== 'number' || !Number.isInteger(item) || item < 1) {
        return { ok: false, error: t('errors.appUpdate.manifestInvalidRevoked') }
      }
      revoked.push(item)
    }
  }
  const manifest: AppUpdateManifest = {
    versionCode,
    versionName,
    apkUrl: apkParsed.toString(),
    sha256,
    force: o.force === true,
    notes: typeof o.notes === 'string' ? o.notes : '',
    publishedAt: typeof o.publishedAt === 'string' ? o.publishedAt : '',
  }
  if (rollout.value != null) manifest.rollout = rollout.value
  if (minVersionCode.value != null) manifest.minVersionCode = minVersionCode.value
  if (revoked) manifest.revoked = revoked
  return { ok: true, manifest }
}
