import { getCloudSessionToken } from '../../../../src/lib/cloud/prefs.ts'
import { shouldForceCloudSpeech } from '../../../../src/lib/firstRun/state.ts'
import { readHostSpeechAsrPath, readHostSpeechTtsPath } from '../../../../src/lib/capability/hostAiPath.ts'
import {
  isOnDeviceAsrReady,
  isOnDeviceAsrSelected,
  isOnDeviceTtsReady,
  isOnDeviceTtsSelected,
  loadSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './prefs.ts'

/** Per-route speech backend for gateway `sepzok-speech`. */
export type SpeechRouteMode = 'cloud' | 'ondevice' | 'ondevice_missing'

export function speechAsrRouteMode(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
): SpeechRouteMode {
  if (shouldForceCloudSpeech(prefs)) return 'cloud'
  const hasSession = Boolean(getCloudSessionToken())
  const path = readHostSpeechAsrPath(prefs, { hasSession })
  if (path === 'ondevice') return 'ondevice'
  if (
    isOnDeviceAsrSelected(prefs) &&
    !isOnDeviceAsrReady(prefs) &&
    (prefs.pinLocalAsr === true || !hasSession)
  ) {
    return 'ondevice_missing'
  }
  return 'cloud'
}

export function speechTtsRouteMode(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
): SpeechRouteMode {
  if (shouldForceCloudSpeech(prefs)) return 'cloud'
  const hasSession = Boolean(getCloudSessionToken())
  const path = readHostSpeechTtsPath(prefs, { hasSession })
  if (path === 'ondevice') return 'ondevice'
  if (
    isOnDeviceTtsSelected(prefs) &&
    !isOnDeviceTtsReady(prefs) &&
    (prefs.pinLocalTts === true || !hasSession)
  ) {
    return 'ondevice_missing'
  }
  return 'cloud'
}

export type SpeechGatewayPlan =
  | { kind: 'cloud' }
  | { kind: 'ondevice' }
  | {
      kind: 'hybrid'
      asr: SpeechRouteMode
      tts: SpeechRouteMode
    }

export function resolveSpeechGatewayPlan(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
): SpeechGatewayPlan {
  const asr = speechAsrRouteMode(prefs)
  const tts = speechTtsRouteMode(prefs)
  if (asr === 'cloud' && tts === 'cloud') return { kind: 'cloud' }
  if (asr === 'ondevice' && tts === 'ondevice') return { kind: 'ondevice' }
  return { kind: 'hybrid', asr, tts }
}

export function speechGatewayPlanNeedsCloudCredential(
  plan: SpeechGatewayPlan,
): boolean {
  if (plan.kind === 'cloud' || plan.kind === 'hybrid') {
    return plan.kind === 'cloud' || plan.asr === 'cloud' || plan.tts === 'cloud'
  }
  return false
}
