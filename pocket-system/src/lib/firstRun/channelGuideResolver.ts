/**
 * Pure first-entry task card rules. No live storage or network reads,
 * so tests can import this file without the host speech stack.
 */
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export const CHANNEL_GUIDE_KEY = 'sepzok.firstRun.channelGuide.v1'

export type ChannelGuideKind = 'login' | 'byok'

export type ChannelGuideInput = {
  guideSeen: boolean
  playerBoot: boolean
  intlSetupPending: boolean
  hasSession: boolean
  hasOwnKey: boolean
  onDeviceReady: boolean
  loginAllowed: boolean
  byokAllowed: boolean
}

export function resolveChannelGuide(
  input: ChannelGuideInput,
): ChannelGuideKind | null {
  if (input.guideSeen) return null
  if (input.playerBoot) return null
  if (input.intlSetupPending) return null
  if (input.hasSession) return null
  if (input.hasOwnKey) return null
  if (input.onDeviceReady) return null
  if (input.loginAllowed) return 'login'
  return input.byokAllowed ? 'byok' : null
}

export function readChannelGuideSeen(): boolean {
  try {
    const raw = hostStorageGet(CHANNEL_GUIDE_KEY)
    return raw === 'skipped' || raw === 'acted'
  } catch {
    return false
  }
}

export function markChannelGuideSeen(value: 'skipped' | 'acted'): void {
  try {
    hostStorageSet(CHANNEL_GUIDE_KEY, value)
  } catch {
    /* ignore */
  }
}
