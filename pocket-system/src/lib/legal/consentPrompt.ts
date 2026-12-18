/**
 * Which agreement dialog, if any, this launch or feature request shows.
 *
 * One dialog; packs differ only on *when* launch opens it:
 * - China pack (`zh-CN`): cold start shows `first-run` when never accepted,
 *   or `updated` when an older version was accepted (store / PIPL gate).
 * - Every other pack (English / intl): cold start never shows `first-run`.
 *   Consent is asked where an official online feature is first used
 *   (login / models / cloud). Launch may show `updated` only when an older
 *   version was accepted *and* official services are in use (GDPR / CCPA
 *   material-change notice; no "check the policy regularly").
 *
 * Declining either variant enters experience mode (basic features stay;
 * no account, official models, or cloud) — never an exit. Experience mode
 * is not asked again at launch.
 */
export type LegalPromptVariant = 'first-run' | 'updated'

export type LaunchLegalPromptInput = {
  /** `channelConfig().legalPack` for the running build. */
  legalPack: string
  playerBuild: boolean
  /** Persisted `legalAcceptedVersion`; null when never accepted. */
  acceptedVersion: string | null
  /** `legalDocsVersion()` for the running pack. */
  currentVersion: string
  /** Declined an agreement dialog; the app runs account-free. */
  experienceMode: boolean
  /**
   * Non–China packs: launch shows `updated` only when this is true
   * (`needsLegalReconsent` — already on official online services).
   */
  officialServiceInUse: boolean
  /** `?pocket-e2e=1` / login surface bootstrap; tests must not be gated. */
  isE2eLoginSurface?: boolean
  /** Create replay must never be gated. */
  createReplayActive?: boolean
}

function isChinaPack(legalPack: string): boolean {
  return legalPack.trim() === 'zh-CN'
}

export function legalPromptVariant(
  acceptedVersion: string | null,
): LegalPromptVariant {
  return acceptedVersion ? 'updated' : 'first-run'
}

export function launchLegalPrompt(
  input: LaunchLegalPromptInput,
): LegalPromptVariant | null {
  if (input.playerBuild) return null
  if (input.isE2eLoginSurface || input.createReplayActive) return null
  if (input.experienceMode) return null
  if (input.acceptedVersion === input.currentVersion) return null
  if (!input.acceptedVersion) {
    return isChinaPack(input.legalPack) ? 'first-run' : null
  }
  if (isChinaPack(input.legalPack) || input.officialServiceInUse) return 'updated'
  return null
}

/** i18n key of the change summary shown by the `updated` dialog. */
export function legalChangesKey(version: string): string {
  return `settings.online.legal.changes.v${version.replace(/-/g, '')}`
}
