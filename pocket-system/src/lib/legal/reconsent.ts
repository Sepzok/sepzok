import {
  CloudNotConfiguredError,
  needsLegalReconsent,
  skipsOfficialLegal,
} from '../cloud/commercial-core.ts'
import { isCreateReplayActive } from '../studio/replayChatRegistry.ts'
import { hasLegalAccepted } from '../cloud/serviceProfile.ts'
import { t } from '../i18n/runtime.ts'
import { createReplayDevActive } from './consentPromptLive.ts'

type PushFn = (resolve: (ok: boolean) => void) => void

let pushHost: PushFn | null = null

/** `LegalConsentPrompt` registers itself to answer feature requests. */
export function bindLegalConsentHost(fn: PushFn | null): void {
  pushHost = fn
}

/**
 * Ask for the current agreements where an online feature needs them.
 * Resolves false when the user declines or no host is mounted (tests / OSS).
 */
export function requestLegalConsent(): Promise<boolean> {
  if (hasLegalAccepted()) return Promise.resolve(true)
  return new Promise((resolve) => {
    if (!pushHost) {
      resolve(false)
      return
    }
    pushHost(resolve)
  })
}

/**
 * Official online action without consent to the current version: show the
 * agreement dialog, then continue or throw. Self-host / already accepted skip.
 */
export async function ensureOfficialLegalAccepted(
  feature: string,
  backendId?: string,
): Promise<void> {
  if (createReplayDevActive() || isCreateReplayActive()) return
  if (hasLegalAccepted()) return
  if (skipsOfficialLegal(feature, backendId)) return
  if (!needsLegalReconsent()) return
  const ok = await requestLegalConsent()
  if (ok) return
  throw new CloudNotConfiguredError(
    feature,
    t('errors.cloud.legalReconsentRequired'),
    'legal_reconsent_required',
  )
}
