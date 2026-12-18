/**
 * Home bottom chat dock: voice hold availability from capability profile.
 */

import { capabilityOn } from '../capability/query.ts'

export function homeDockVoiceInputOn(
  _env?: ImportMetaEnv,
): boolean {
  return capabilityOn('home.dockVoice')
}

export const HOME_CHAT_MESSAGE_PLACEHOLDER = 'chrome.home.messageInput' as const
export const HOME_CHAT_MESSAGE_OR_HOLD_PLACEHOLDER =
  'chrome.home.messageOrHoldToTalk' as const