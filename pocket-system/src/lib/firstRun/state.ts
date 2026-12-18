/**
 * First-run phases: firstMake (connect AI) → done.
 * `ritual` is a leftover stored value; treat it as firstMake.
 *
 * Cold start is home for both priorities. The login card and the
 * own-connection page are not boot surfaces. Create, official models,
 * and cloud writes open login or AI settings when that action needs them.
 *
 * firstMake settles on the first home boot. It does not wait for a key.
 */
import { markOnboardingDone, isOnboardingDone } from '../settings.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
import { isPreferOfficialCloudBuild, readStoredPreferOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import {
  isOnDeviceAsrReady,
  isOnDeviceTtsReady,
  loadSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from '../speech/speechBridge.generated.ts'

const PHASE_KEY = 'sepzok.firstRun.phase'
const MADE_KEY = 'sepzok.firstRun.made'
const PROMPT_KEY = 'sepzok.ondevice.prompt.v1'
export const FIRST_RUN_CHANGE_EVENT = 'pocket-first-run-changed'

export type FirstRunPhase = 'ritual' | 'firstMake' | 'done'

const PHASES = new Set<string>(['ritual', 'firstMake', 'done'])

function emit(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(FIRST_RUN_CHANGE_EVENT))
}

function isPhase(value: unknown): value is FirstRunPhase {
  return typeof value === 'string' && PHASES.has(value)
}

export function getFirstRunPhase(): FirstRunPhase {
  if (typeof localStorage === 'undefined') return 'done'
  const raw = hostStorageGet(PHASE_KEY)
  if (raw === 'ritual') return 'firstMake'
  if (isPhase(raw)) return raw
  // Upgrade: welcome already finished before firstRun existed.
  return isOnboardingDone() ? 'done' : 'firstMake'
}

export function isFirstRunDone(): boolean {
  return getFirstRunPhase() === 'done'
}

export function shouldForceCloudSpeech(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  preferOfficialCloudBuild = readStoredPreferOfficialCloud() ??
    isPreferOfficialCloudBuild(),
): boolean {
  if (!preferOfficialCloudBuild) return false
  if (isFirstRunDone()) return false
  if (isOnDeviceAsrReady(prefs) || isOnDeviceTtsReady(prefs)) return false
  return true
}

export function setFirstRunPhase(phase: FirstRunPhase): FirstRunPhase {
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(PHASE_KEY, phase)
  }
  emit()
  return phase
}

/** Welcome ritual finished. Home boot then marks first-run done. */
export function markFirstRunRitualDone(): FirstRunPhase {
  markOnboardingDone()
  return setFirstRunPhase('firstMake')
}

/** @deprecated Boot does not offer the login card. Delete in a later cleanup. */
export function shouldOfferInviteAfterRitual(input: {
  onboardingDone: boolean
  cloudBuild: boolean
  supportsInvite: boolean
  hasSession: boolean
  inviteSettled: boolean
  preferOfficialCloudBuild?: boolean
}): boolean {
  if (input.preferOfficialCloudBuild === false) return false
  if (!input.cloudBuild || !input.supportsInvite) return false
  if (input.hasSession || input.inviteSettled) return false
  return true
}

/** Home boot finishes firstMake. Login and keys are later doors. */
export function settleFirstRunIfInviteClosed(_input?: {
  onboardingDone: boolean
  cloudBuild: boolean
  supportsInvite: boolean
  hasSession: boolean
  inviteSettled: boolean
  preferOfficialCloudBuild: boolean
}): FirstRunPhase {
  void _input
  const phase = getFirstRunPhase()
  if (phase !== 'firstMake') return phase
  return markFirstRunDone()
}

export function markFirstRunDone(): FirstRunPhase {
  markOnboardingDone()
  return setFirstRunPhase('done')
}

/** Studio path finished a first make — eligible for the later on-device prompt. */
export function markFirstRunMade(): FirstRunPhase {
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(MADE_KEY, '1')
  }
  return markFirstRunDone()
}

export function isFirstRunMade(): boolean {
  if (typeof localStorage === 'undefined') return false
  return hostStorageGet(MADE_KEY) === '1'
}

export function resetFirstRun(): void {
  if (typeof localStorage === 'undefined') return
  hostStorageRemove(PHASE_KEY)
  hostStorageRemove(MADE_KEY)
  hostStorageRemove(PROMPT_KEY)
  emit()
}

export function isOnDevicePromptDismissed(): boolean {
  if (typeof localStorage === 'undefined') return false
  return hostStorageGet(PROMPT_KEY) === '1'
}

export function dismissOnDevicePrompt(): void {
  if (typeof localStorage !== 'undefined') {
    hostStorageSet(PROMPT_KEY, '1')
  }
  emit()
}

export function shouldOfferOnDevicePrompt(input: {
  firstRunDone: boolean
  made: boolean
  dismissed: boolean
  android: boolean
  installedSpeechIds: readonly string[]
}): boolean {
  if (!input.firstRunDone || !input.made || input.dismissed || !input.android) {
    return false
  }
  return input.installedSpeechIds.length === 0
}
