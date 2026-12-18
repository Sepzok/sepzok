import type { PlayerTemplateCapabilityId } from './playerTemplateCaps.generated.ts'

/**
 * Player fit table: which host connection ids the packed player can run, and
 * which channel-manifest capability decides it. The verdict is derived from the
 * template's capability archive (playerTemplateCaps.generated.ts), not from a
 * hand-kept list of connection ids.
 */

/** Profile id whose capability states the generated player archive carries. */
export const PLAYER_TEMPLATE_PROFILE_ID = 'android-player-oss-x-sideload'

/**
 * Connection id → capability id (a channel `capabilities` key). The verdict
 * follows that capability's on/off state in the template archive.
 */
export const PLAYER_FIT_CAPABILITY: Readonly<Record<string, PlayerTemplateCapabilityId>> = {
  'sepzok-reply': 'ondevice.llm',
  'sepzok-translate': 'ondevice.llm',
  'sepzok-speech': 'ondevice.speech',
  'sepzok-image': 'ondevice.image',
  'sepzok-ocr': 'ondevice.ocr',
  'sepzok-detect': 'ondevice.detect',
  'sepzok-decision': 'ondevice.decision',
  'sepzok-activity': 'activity.steps',
  'sepzap-lan': 'lan.rooms',
  'sepzap-remind': 'alarm.exact',
}

/**
 * Host-native bridges that every template carries: kernel host units or the
 * app shell itself, never provided by a plugin switch. Each value is a host
 * unit id and must not appear in docs/plugin-contract/capability-map.json.
 */
export const CORE_ALWAYS: Readonly<Record<string, string>> = {
  'sepzok-media': 'device-media',
  'sepzok-camera': 'device-media',
  'sepzok-files': 'files',
  'sepzok-motion': 'device-motion',
  'sepzok-shake': 'device-motion',
  'sepzok-device': 'device-wake',
  'sepzap-share': 'share-send',
  'sepzap-clipboard': 'clipboard',
}

/**
 * Official cloud connections. They are never runnable in the player, whatever
 * the archive says. This is a domain contract.
 */
export const NEVER_IN_PLAYER: readonly string[] = [
  'sepzok-llm',
  'sepzok-web',
  'sepzok-video',
  'sepzap-cloud',
]
