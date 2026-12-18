import { legalPackId } from '../distribution/compliance.ts'
import { needsLegalReconsent } from '../cloud/commercial-core.ts'
import { getLegalAcceptedVersion } from '../cloud/serviceProfile.ts'
import { isPlayerBuild } from '../player/mode.ts'
import { isE2eLoginSurface } from '../e2eQuery.ts'
import { isCreateReplayActive } from '../studio/replayChatRegistry.ts'
import { legalDocsVersion } from './docs.ts'
import { isExperienceMode } from './experienceMode.ts'
import {
  launchLegalPrompt,
  legalPromptVariant,
  type LegalPromptVariant,
} from './consentPrompt.ts'

export function createReplayDevActive(): boolean {
  if (typeof location === 'undefined') return false
  return Boolean(
    new URLSearchParams(location.search).get('pocket-create-replay')?.trim(),
  )
}

/** The agreement dialog this launch opens with, read once at boot. */
export function readLaunchLegalPrompt(): LegalPromptVariant | null {
  return launchLegalPrompt({
    legalPack: legalPackId(),
    playerBuild: isPlayerBuild(),
    acceptedVersion: getLegalAcceptedVersion(),
    currentVersion: legalDocsVersion(),
    experienceMode: isExperienceMode(),
    officialServiceInUse: needsLegalReconsent(),
    isE2eLoginSurface: isE2eLoginSurface(),
    createReplayActive: isCreateReplayActive() || createReplayDevActive(),
  })
}

/** Wording for a consent request raised by an online feature. */
export function readFeatureLegalPrompt(): LegalPromptVariant {
  return legalPromptVariant(getLegalAcceptedVersion())
}
