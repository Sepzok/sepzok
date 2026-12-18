/**
 * Host speech + chat path: Sepzok Cloud when the prefer-cloud switch
 * is on and signed in; local / own-key otherwise. A settings pin on local
 * still wins. No silent cloud fallback while prefer-cloud is off.
 */
import { prefersOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { ownChatConnection, ownChatSettings } from '../llm/chatConnection.ts'
import { onDeviceLocalToolsEnabled } from '../distribution/mode.ts'
import { speechTtsBackendShipped } from './hostPluginBundle.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_SYSTEM_ID,
  isSystemTtsPluginId,
} from '../speech/ondevice/ids.ts'
import {
  isOnDeviceAsrReady,
  isOnDeviceTtsReady,
  loadSpeechOnDevicePrefs,
  saveSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from '../speech/speechBridge.generated.ts'
import type { ApiSettings } from '../../types.ts'
import { loadSettings } from '../settings.ts'

export type HostSpeechPath = 'cloud' | 'ondevice' | 'none'

export type HostSpeechPathInput = {
  hasSession: boolean
  localTools: boolean
  pinLocal: boolean
  localReady: boolean
  /** Omitted callers follow prefersOfficialCloud(). */
  preferOfficial?: boolean
}

export function resolveHostSpeechPath(input: HostSpeechPathInput): HostSpeechPath {
  if (input.pinLocal) return input.localReady ? 'ondevice' : 'none'
  const prefer =
    input.preferOfficial ??
    prefersOfficialCloud({ hasSession: input.hasSession })
  if (prefer && input.hasSession) return 'cloud'
  if (input.localTools && input.localReady) return 'ondevice'
  return 'none'
}

export function readHostSpeechAsrPath(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  opts: {
    hasSession?: boolean
    localTools?: boolean
    preferOfficial?: boolean
  } = {},
): HostSpeechPath {
  if (!prefs.speechAsrPluginId) return 'none'
  const hasSession = opts.hasSession ?? Boolean(getCloudSessionToken())
  return resolveHostSpeechPath({
    hasSession,
    localTools: opts.localTools ?? onDeviceLocalToolsEnabled(),
    pinLocal: prefs.pinLocalAsr === true,
    localReady: isOnDeviceAsrReady(prefs),
    preferOfficial:
      opts.preferOfficial ?? prefersOfficialCloud({ hasSession }),
  })
}

export function readHostSpeechTtsPath(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  opts: {
    hasSession?: boolean
    localTools?: boolean
    preferOfficial?: boolean
  } = {},
): HostSpeechPath {
  if (!prefs.speechTtsPluginId) return 'none'
  if (
    isSystemTtsPluginId(prefs.speechTtsPluginId) &&
    speechTtsBackendShipped(prefs.speechTtsPluginId)
  ) {
    return 'ondevice'
  }
  const hasSession = opts.hasSession ?? Boolean(getCloudSessionToken())
  return resolveHostSpeechPath({
    hasSession,
    localTools: opts.localTools ?? onDeviceLocalToolsEnabled(),
    pinLocal: prefs.pinLocalTts === true,
    localReady: isOnDeviceTtsReady(prefs),
    preferOfficial:
      opts.preferOfficial ?? prefersOfficialCloud({ hasSession }),
  })
}

export function resolveWiredSpeechAsrId(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  opts: {
    hasSession?: boolean
    localTools?: boolean
    preferOfficial?: boolean
  } = {},
): string {
  if (!prefs.speechAsrPluginId) return ''
  const localTools = opts.localTools ?? onDeviceLocalToolsEnabled()
  if (!localTools) {
    return SPEECH_ASR_CLOUD_ID
  }
  if (readHostSpeechAsrPath(prefs, { ...opts, localTools }) === 'ondevice') {
    return prefs.speechAsrPluginId
  }
  return SPEECH_ASR_CLOUD_ID
}

export function resolveWiredSpeechTtsId(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  opts: {
    hasSession?: boolean
    localTools?: boolean
    preferOfficial?: boolean
  } = {},
): string {
  if (!prefs.speechTtsPluginId) return ''
  if (
    isSystemTtsPluginId(prefs.speechTtsPluginId) &&
    speechTtsBackendShipped(prefs.speechTtsPluginId)
  ) {
    return prefs.speechTtsPluginId
  }
  const localTools = opts.localTools ?? onDeviceLocalToolsEnabled()
  if (!localTools) {
    if (speechTtsBackendShipped(SPEECH_TTS_CLOUD_ID)) return SPEECH_TTS_CLOUD_ID
    if (speechTtsBackendShipped(SPEECH_TTS_SYSTEM_ID)) return SPEECH_TTS_SYSTEM_ID
    return SPEECH_TTS_CLOUD_ID
  }
  if (readHostSpeechTtsPath(prefs, { ...opts, localTools }) === 'ondevice') {
    return prefs.speechTtsPluginId
  }
  return SPEECH_TTS_CLOUD_ID
}

/**
 * Network writer for the official chat route only.
 * On-device models belong to the ondevice route — do not count them here, or
 * prefer-own + installed SLM falsely becomes "official" and then fails as login.
 */
export function isChatNetworkReady(
  settings: ApiSettings = loadSettings(),
  hasSession = Boolean(getCloudSessionToken()),
  preferOfficial = prefersOfficialCloud({ hasSession }),
): boolean {
  if (preferOfficial && hasSession) return true
  return Boolean(ownChatConnection(settings))
}

/** Force official or own-key transport so Studio on-device bind cannot hijack. */
export function chatNetworkSettings(
  settings: ApiSettings = loadSettings(),
  hasSession = Boolean(getCloudSessionToken()),
  preferOfficial = prefersOfficialCloud({ hasSession }),
): ApiSettings {
  if (preferOfficial && hasSession) {
    return { ...settings, capability: 'chat', aiTransport: 'pocket_proxy' }
  }
  return ownChatSettings(settings)
}

/** Login catch-up: keep settings pins, send auto-selected packs back to cloud. */
/** Signed-out and nothing ready — not “cloud still fetching catalog”. */
export function shouldOfferHostCapabilitySheet(
  path: HostSpeechPath = readHostSpeechAsrPath(),
): boolean {
  return path === 'none'
}

export function applyPreferCloudSpeechAfterLogin(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  preferOfficial = prefersOfficialCloud(),
): SpeechOnDevicePrefs {
  if (!preferOfficial) return prefs
  const patch: Partial<SpeechOnDevicePrefs> = {}
  if (
    prefs.speechAsrPluginId &&
    prefs.pinLocalAsr !== true &&
    prefs.speechAsrPluginId !== SPEECH_ASR_CLOUD_ID
  ) {
    patch.speechAsrPluginId = SPEECH_ASR_CLOUD_ID
  }
  if (
    prefs.speechTtsPluginId &&
    prefs.pinLocalTts !== true &&
    prefs.speechTtsPluginId !== SPEECH_TTS_CLOUD_ID
  ) {
    patch.speechTtsPluginId = SPEECH_TTS_CLOUD_ID
  }
  if (!Object.keys(patch).length) return prefs
  return saveSpeechOnDevicePrefs(patch)
}
