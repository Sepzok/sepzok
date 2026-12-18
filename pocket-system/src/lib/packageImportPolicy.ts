/**
 * User-channel package install policy.
 *
 * User installs must be local package bytes only (file picker, system share
 * inline JSON, clipboard JSON, or LAN nearby transfer). Remote URL / deep-link
 * / slug→fetch install is forbidden.
 *
 * Official catalog uses downloadOfficialAppPackage (sha256) — not this module.
 */

import { t } from './i18n/runtime.ts'
import { externalFileImportOn } from './fileImport/external.ts'

/** Shown after user-channel installs (file / share package / clipboard / LAN). */
export function userImportUnverifiedHint(): string {
  return t('library.import.unverifiedHint')
}

export function userPeerTransferHint(): string {
  return t('library.import.peerTransferHint')
}

export function linkInstallForbiddenMessage(): string {
  if (!externalFileImportOn()) return t('library.import.linkForbiddenPlain')
  return t('library.import.linkForbidden', {
    peerHint: userPeerTransferHint(),
  })
}

/** @deprecated Prefer linkInstallForbiddenMessage() */
export const LINK_INSTALL_FORBIDDEN_MESSAGE = linkInstallForbiddenMessage

/** @deprecated Prefer userImportUnverifiedHint() */
export const USER_IMPORT_UNVERIFIED_HINT = userImportUnverifiedHint

/** @deprecated Prefer userPeerTransferHint() */
export const USER_PEER_TRANSFER_HINT = userPeerTransferHint

/** Always false — remote/deep-link user install is removed. */
export function isRemotePackageImportAllowed(): boolean {
  return false
}

export function isAllowedSameOriginPackagePath(pathname: string): boolean {
  if (!pathname.startsWith('/packages/')) return false
  return (
    pathname.endsWith('.sepzok.json') ||
    pathname.endsWith('.sepzok-skin.json')
  )
}

/**
 * User-channel URL fetch install is forbidden (including same-origin).
 * Kept so call sites fail loudly if any remain.
 */
export function assertUserPackageImportUrlAllowed(
  _absoluteUrl: string,
  _origin?: string,
  _options?: { allowRemote?: boolean },
): void {
  throw new Error(linkInstallForbiddenMessage())
}

export function formatUserImportSuccessMessage(appName: string): string {
  return t('library.import.success', { name: appName })
}

export function formatUserImportResultMessage(
  appName: string,
  skipped?: 'version_stale' | 'version_incomparable',
): string {
  if (skipped) return t('library.import.alreadyCurrent', { name: appName })
  return formatUserImportSuccessMessage(appName)
}
