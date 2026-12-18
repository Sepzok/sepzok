/**
 * What is still open after first-run finished without a cloud session
 * (own key or on-device stack). Daily UI picks these up when needed.
 */
import { shouldOfferOnDevicePrompt } from './state.ts'

export type DeferredAfterInviteSkip = {
  /** Settings → 我 / hold-to-talk / official AI. */
  login: boolean
  /** Required when they later sign in. */
  legal: boolean
  /** Home overlay after a finished make, or Settings → 语音. */
  ondevice: boolean
}

export function unresolvedAfterInviteSkip(input: {
  hasSession: boolean
  legalAccepted: boolean
  made: boolean
  ondeviceDismissed: boolean
  android: boolean
  installedSpeechIds: readonly string[]
}): DeferredAfterInviteSkip {
  return {
    login: !input.hasSession,
    legal: !input.hasSession && !input.legalAccepted,
    ondevice: shouldOfferOnDevicePrompt({
      firstRunDone: true,
      made: input.made,
      dismissed: input.ondeviceDismissed,
      android: input.android,
      installedSpeechIds: input.installedSpeechIds,
    }),
  }
}
