import { t } from '../i18n/runtime.ts'
import { assertShaMatch } from '../assetKits/parse.ts'
import type { OfficialTemplateMeta } from './types.ts'

/** User-facing copy when a non-bundled sample is not in hand. */
export function officialAppOpenFileError(): Error {
  return new Error(t('errors.cloud.officialAppOpenFile'))
}

/**
 * Samples are not served from the online shelf. Callers must open a local
 * `.sepzok.json` instead of downloading.
 */
export async function downloadVerifiedOfficialPackage(
  _templateId: string,
  _expectedSha256?: string,
): Promise<{ raw: string; sha256: string }> {
  throw officialAppOpenFileError()
}

/** Fail closed: official packs must have a catalog or response sha256. */
export function requireOfficialPackageSha(
  computed: string,
  listed: string,
  headerSha: string,
  templateId: string,
): void {
  const expected = (listed || headerSha || '').toLowerCase()
  if (!expected) {
    throw new Error(t('errors.cloud.officialAppShaMissing', { id: templateId }))
  }
  assertShaMatch(computed, expected, templateId)
}

export function cloudTemplateNeedsDownload(
  meta: Pick<OfficialTemplateMeta, 'source' | 'kind'>,
): boolean {
  return meta.source === 'cloud' && (meta.kind === 'app' || meta.kind === 'domain')
}

/** Local catalog only; the online shelf no longer lists versions. */
export async function overlayOfficialTemplateVersion(
  meta: OfficialTemplateMeta,
): Promise<OfficialTemplateMeta> {
  return meta
}
