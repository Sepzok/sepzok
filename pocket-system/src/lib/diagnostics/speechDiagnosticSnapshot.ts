/**
 * Compact speech routing / engine state for diagnostic packs and test failures.
 */

import { isGatewayPaired } from '../gateway/client.ts'
import {
  canUseOnDeviceSpeechInfer,
  readOnDeviceSpeechEngineStatus,
  readOnDeviceSpeechRuntimeStatus,
} from '../speech/speechBridge.generated.ts'
import { loadSpeechOnDevicePrefs } from '../speech/speechBridge.generated.ts'
import {
  speechAsrRouteMode,
  speechTtsRouteMode,
} from '../speech/speechBridge.generated.ts'

export type SpeechDiagnosticSnapshot = {
  gatewayPaired: boolean
  asrRoute: string
  ttsRoute: string
  asrPluginId: string
  ttsPluginId: string
  installedPackIds: string[]
  nativePackIds: string[]
  loadedAsrPackId: string
  loadedTtsPackId: string
  engine: {
    installed: boolean
    linked: boolean
    version: string
    abi: string
    available: boolean
  } | null
}

export function readSpeechDiagnosticSnapshot(): SpeechDiagnosticSnapshot {
  const prefs = loadSpeechOnDevicePrefs()
  let gatewayPaired = false
  if (typeof window !== 'undefined') {
    try {
      gatewayPaired = isGatewayPaired()
    } catch {
      gatewayPaired = false
    }
  }
  const engine =
    canUseOnDeviceSpeechInfer() ? readOnDeviceSpeechEngineStatus() : null
  const runtime = canUseOnDeviceSpeechInfer()
    ? readOnDeviceSpeechRuntimeStatus()
    : null
  return {
    gatewayPaired,
    asrRoute: speechAsrRouteMode(prefs),
    ttsRoute: speechTtsRouteMode(prefs),
    asrPluginId: prefs.speechAsrPluginId,
    ttsPluginId: prefs.speechTtsPluginId,
    installedPackIds: [...prefs.installedPackIds],
    nativePackIds: runtime?.installedPackIds ?? [],
    loadedAsrPackId: runtime?.loadedAsrPackId ?? '',
    loadedTtsPackId: runtime?.loadedTtsPackId ?? '',
    engine: engine
      ? {
          installed: Boolean(engine.installed),
          linked: Boolean(engine.linked),
          version: engine.version,
          abi: engine.abi,
          available: Boolean(engine.available),
        }
      : null,
  }
}
