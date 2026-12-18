/**
 * First-run connect helpers. Cold start can finish without a key or a
 * session (no auto-seeded experience packs). Login, an own key, and the
 * on-device stack are later doors (create / official model / cloud write).
 */
import type { ApiSettings, AppView } from '../../types.ts'
import { markCreateGuideDone } from '../createGuide/state.ts'
import { isInviteGateSettled, setInviteGateState } from '../inviteGate.ts'
import { hasCreateWriter } from '../cloud/preferOfficialCloud.ts'
import { POCKET_OFFICIAL_PROVIDER_ID } from '../llm/aiProviders.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import {
  buildDefaultSetupJobs,
  resolveDefaultOnDeviceStack,
  type DefaultOnDeviceStack,
} from '../ondevice/defaultStack.ts'
import { canUseOnDeviceSetup } from '../ondevice/setupState.ts'
import { loadSettings } from '../settings.ts'
import { hasLocalAppStudioModel } from '../studio/createOffline.ts'
import { loadSpeechOnDevicePrefs } from '../speech/speechBridge.generated.ts'
import { getFirstRunPhase, markFirstRunDone } from './state.ts'

export function hasSavedOwnAiKey(
  settings: ApiSettings = loadSettings(),
): boolean {
  return (settings.providers ?? []).some(
    (p) =>
      p.id !== POCKET_OFFICIAL_PROVIDER_ID &&
      p.kind === 'chat_completions' &&
      Boolean(p.apiKey?.trim()),
  )
}

export function isDefaultOnDeviceStackReady(input: {
  installedSpeechIds: readonly string[]
  installedSlmIds: readonly string[]
  stack?: DefaultOnDeviceStack
}): boolean {
  const stack = input.stack ?? resolveDefaultOnDeviceStack()
  if (!stack) return false
  return (
    buildDefaultSetupJobs({
      stack,
      installedSpeechIds: [...input.installedSpeechIds],
      installedSlmIds: [...input.installedSlmIds],
    }).length === 0
  )
}

export function readDefaultOnDeviceStackReady(): boolean {
  return isDefaultOnDeviceStackReady({
    installedSpeechIds: loadSpeechOnDevicePrefs().installedPackIds,
    installedSlmIds: loadOnDeviceLlmPrefs().installedModelIds,
  })
}

export function isFirstRunConnectPending(): boolean {
  return getFirstRunPhase() === 'firstMake' && !isInviteGateSettled()
}

export type FirstRunBootView = Extract<
  AppView,
  'invite' | 'onboarding' | 'scene'
>

/** Cold start is home. Login and the key form open later, when an action needs them. */
export function resolveFirstRunBootView(): FirstRunBootView {
  return 'scene'
}

export function canOfferOnDeviceRefusalPath(): boolean {
  return canUseOnDeviceSetup()
}

export function completeFirstRunOwnPath(): void {
  setInviteGateState('skipped')
  markFirstRunDone()
  markCreateGuideDone()
}

/** Finish first-run when a create writer is already ready. */
export function tryCompleteFirstRunOwnPath(): boolean {
  if (!isFirstRunConnectPending()) return false
  if (
    hasCreateWriter({
      hasSession: false,
      hasOwnKey: hasSavedOwnAiKey(),
      onDeviceReady:
        readDefaultOnDeviceStackReady() || hasLocalAppStudioModel(),
    })
  ) {
    completeFirstRunOwnPath()
    return true
  }
  return false
}

export function hasStudioGenerationPath(input: {
  hasSession: boolean
  hasOwnKey: boolean
  onDeviceReady?: boolean
}): boolean {
  return hasCreateWriter({
    hasSession: input.hasSession,
    hasOwnKey: input.hasOwnKey,
    onDeviceReady: input.onDeviceReady === true,
  })
}

export type StudioCreateConnectTarget =
  | 'proceed'
  | 'ai-settings'
  | 'account'
  | 'invite'

/** Where create goes when the writer is not ready. An available official account takes priority for guests. */
export function studioCreateConnectTarget(input: {
  hasGenerationPath: boolean
  byokUiEnabled: boolean
  cloudEnabled: boolean
  hasSession: boolean
  preferOfficialCloudBuild: boolean
  /** Official-cloud channel: account (not a model choice) is the missing piece. */
  officialProfile?: boolean
}): StudioCreateConnectTarget {
  if (input.hasGenerationPath) return 'proceed'
  if (input.officialProfile === true && !input.hasSession) return 'account'
  if (input.byokUiEnabled) return 'ai-settings'
  if (
    input.preferOfficialCloudBuild &&
    input.cloudEnabled &&
    !input.hasSession
  ) {
    // Missing piece is who you are, not which model: send people to sign-in
    // (the invite code, when the deploy needs one, is part of that flow).
    return 'account'
  }
  return 'ai-settings'
}
