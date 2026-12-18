import { defaultModelIdForCapabilityTier } from '../llm/ondevice/tiers.ts'
import { canUseOnDeviceLlm } from '../llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import { hostDialogueSettings, hostLlmUsesProxy } from '../gateway/syncLlm.ts'
import { getCloudSessionToken, isCloudEnabled } from '../cloud/index.ts'
import { loadSettings } from '../settings.ts'
import type { ApiSettings } from '../../types.ts'
import { TRANSLATE_MAX_CHARS } from './prompt.ts'
import { loadTranslatePrefs, type TranslatePref } from './prefs.ts'

export type TranslateRoute =
  | { kind: 'offline' }
  | { kind: 'online' }
  | { kind: 'none' }

export type TranslateReadiness = {
  offlineReady: boolean
  onlineReady: boolean
}

export function isTranslateOfflineReady(
  installedModelIds: readonly string[] = loadOnDeviceLlmPrefs().installedModelIds,
): boolean {
  return (
    canUseOnDeviceLlm() &&
    installedModelIds.includes(defaultModelIdForCapabilityTier('standard'))
  )
}

export function isTranslateOnlineReady(
  settings: ApiSettings = loadSettings(),
): boolean {
  settings = hostDialogueSettings(settings)
  if (hostLlmUsesProxy(settings)) {
    return Boolean(isCloudEnabled() && getCloudSessionToken())
  }
  return Boolean(
    settings.baseUrl?.trim() &&
      settings.apiKey?.trim() &&
      settings.model?.trim(),
  )
}

export function readTranslateReadiness(): TranslateReadiness {
  return {
    offlineReady: isTranslateOfflineReady(),
    onlineReady: isTranslateOnlineReady(),
  }
}

/** One source, decided before the call. Pref offline/online do not fall through. */
export function resolveTranslateRoute(
  text: string,
  prefs: TranslatePref = loadTranslatePrefs().engine,
  ready: TranslateReadiness = readTranslateReadiness(),
): TranslateRoute {
  const trimmed = String(text || '').trim()
  if (!trimmed || trimmed.length > TRANSLATE_MAX_CHARS) return { kind: 'none' }
  if (prefs === 'offline') return ready.offlineReady ? { kind: 'offline' } : { kind: 'none' }
  if (prefs === 'online') return ready.onlineReady ? { kind: 'online' } : { kind: 'none' }
  if (ready.offlineReady) return { kind: 'offline' }
  if (ready.onlineReady) return { kind: 'online' }
  return { kind: 'none' }
}
