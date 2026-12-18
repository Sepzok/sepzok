import { readOnDeviceSpeechEngineStatus } from '../speech/speechBridge.generated.ts'
import { loadSpeechOnDevicePrefs } from '../speech/speechBridge.generated.ts'
import {
  getFirstRunPhase,
  isFirstRunMade,
  isOnDevicePromptDismissed,
  type FirstRunPhase,
} from './state.ts'

export type FirstRunInvitationKind = 'speechIo' | 'make' | 'makeTapOnly' | 'ondevice'

export type FirstRunInvitation = {
  kind: FirstRunInvitationKind
  textKey: string
  chipIds: readonly string[]
}

export const FIRST_RUN_SEED_KEYS: Record<string, string> = {
  self: 'chrome.firstRun.seed.self',
  play: 'chrome.firstRun.seed.play',
}

export function resolveFirstRunInvitation(_input: {
  phase: FirstRunPhase
  cloudSpeechReady: boolean
  android: boolean
  installedSpeechIds: readonly string[]
  promptDismissed: boolean
  made?: boolean
}): FirstRunInvitation | null {
  return null
}

export function readFirstRunInvitation(opts: {
  cloudSpeechReady: boolean
}): FirstRunInvitation | null {
  return resolveFirstRunInvitation({
    phase: getFirstRunPhase(),
    cloudSpeechReady: opts.cloudSpeechReady,
    android: readOnDeviceSpeechEngineStatus()?.available === true,
    installedSpeechIds: loadSpeechOnDevicePrefs().installedPackIds,
    promptDismissed: isOnDevicePromptDismissed(),
    made: isFirstRunMade(),
  })
}
