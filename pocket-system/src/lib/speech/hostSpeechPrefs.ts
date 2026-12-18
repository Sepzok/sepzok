import { getCloudSessionToken, isCloudEnabled } from '../cloud/index.ts'
import { onDeviceLocalToolsEnabled } from '../distribution/mode.ts'
import { syncHostSpeechToGatewayIfReady } from '../gateway/syncSpeech.ts'
import { t } from '../i18n/runtime.ts'
import { speechTtsBackendShipped } from '../capability/hostPluginBundle.ts'
import {
  SPEECH_ASR_CLOUD_ID,
  SPEECH_TTS_CLOUD_ID,
  SPEECH_TTS_SYSTEM_ID,
  isOnDeviceAsrPluginId,
  isOnDeviceTtsPluginId,
  isSystemTtsPluginId,
} from './ondevice/ids.ts'
import {
  canUseOnDeviceSpeechInfer,
  listOnDeviceSpeechPacksFromNative,
  readOnDeviceSpeechEngineStatus,
} from './speechBridge.generated.ts'
import { SPEECH_PACKS } from './speechBridge.generated.ts'
import {
  loadSpeechOnDevicePrefs,
  reconcileSpeechPacksFromNative,
  saveSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './speechBridge.generated.ts'
import { loadSpeechTestCatalog } from './hostSpeechTest.ts'
import {
  isSpeechAsrReady,
  type SpeechCatalogView,
} from './voiceComposer.ts'

export type SpeechProviderKind = 'asr' | 'tts'

export type SpeechProviderOption = {
  id: string
  label: string
  kind: 'cloud' | 'ondevice' | 'system'
  installed: boolean
  ready: boolean
  hint?: string
}

export type SpeechProvidersView = {
  kind: SpeechProviderKind
  selectedId: string
  options: SpeechProviderOption[]
}

export function isOfficialSpeechCloudReady(
  kind: SpeechProviderKind,
  catalog: SpeechCatalogView | null,
  login: { enabled: boolean; hasSession: boolean } = {
    enabled: isCloudEnabled(),
    hasSession: Boolean(getCloudSessionToken()),
  },
): boolean {
  if (!login.enabled || !login.hasSession) return false
  if (kind === 'asr') return isSpeechAsrReady(catalog)
  return Boolean(catalog?.configured && catalog.tts)
}

function cloudReadyForKind(
  kind: SpeechProviderKind,
  catalog: SpeechCatalogView | null,
): boolean {
  return isOfficialSpeechCloudReady(kind, catalog)
}

function cloudHint(kind: SpeechProviderKind): string {
  if (!isCloudEnabled()) {
    return kind === 'asr'
      ? t('settings.speech.testAsrUnavailable')
      : t('settings.speech.testTtsUnavailable')
  }
  if (!getCloudSessionToken()) return t('settings.cloud.account.needEnable')
  return kind === 'asr'
    ? t('settings.speech.testAsrUnavailable')
    : t('settings.speech.testTtsUnavailable')
}

function onDeviceHint(installed: boolean, kind: SpeechProviderKind): string {
  if (!installed) {
    return kind === 'asr'
      ? t('settings.speech.testAsrNeedDownload')
      : t('settings.speech.testTtsNeedDownload')
  }
  if (!canUseOnDeviceSpeechInfer()) return t('settings.speech.androidOnly')
  return kind === 'asr'
    ? t('settings.speech.testAsrUnavailable')
    : t('settings.speech.testTtsUnavailable')
}

function packLabel(packId: string): string {
  const key = `settings.speech.pack.${packId}.title`
  const translated = t(key)
  return translated !== key ? translated : packId
}

export function parseSpeechProviderKind(raw: unknown): SpeechProviderKind {
  return raw === 'tts' ? 'tts' : 'asr'
}

/** Merge native installed pack ids before building provider lists. */
export function refreshSpeechOnDevicePrefsFromNative(): SpeechOnDevicePrefs {
  if (!canUseOnDeviceSpeechInfer()) return loadSpeechOnDevicePrefs()
  const native = listOnDeviceSpeechPacksFromNative()
  if (native == null) return loadSpeechOnDevicePrefs()
  const engine = readOnDeviceSpeechEngineStatus()
  return reconcileSpeechPacksFromNative(native, {
    allowEmpty: Boolean(engine) && !engine.installed,
  })
}

export function buildSpeechProvidersView(
  kind: SpeechProviderKind,
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  catalog: SpeechCatalogView | null = null,
): SpeechProvidersView {
  const cloudId = kind === 'asr' ? SPEECH_ASR_CLOUD_ID : SPEECH_TTS_CLOUD_ID
  const rawSelected =
    kind === 'asr' ? prefs.speechAsrPluginId : prefs.speechTtsPluginId
  const localTools = onDeviceLocalToolsEnabled()
  const cloudOk = cloudReadyForKind(kind, catalog)
  const options: SpeechProviderOption[] = []
  if (kind === 'asr' || speechTtsBackendShipped(cloudId)) {
    options.push({
      id: cloudId,
      label: kind === 'asr' ? t('settings.speech.cloudAsr') : t('settings.speech.cloudTts'),
      kind: 'cloud',
      installed: true,
      ready: cloudOk,
      hint: cloudOk ? undefined : cloudHint(kind),
    })
  }
  if (kind === 'tts' && speechTtsBackendShipped(SPEECH_TTS_SYSTEM_ID)) {
    options.push({
      id: SPEECH_TTS_SYSTEM_ID,
      label: t('settings.speech.systemTts'),
      kind: 'system',
      installed: true,
      ready: true,
    })
  }
  const selectedId =
    localTools || isSystemTtsPluginId(rawSelected)
      ? rawSelected
      : options.some((row) => row.id === rawSelected)
        ? rawSelected
        : options[0]?.id || cloudId

  if (localTools) {
    for (const pack of SPEECH_PACKS) {
      if (pack.kind !== kind) continue
      const installed = prefs.installedPackIds.includes(pack.id)
      const ready = installed && canUseOnDeviceSpeechInfer()
      options.push({
        id: pack.id,
        label: packLabel(pack.id),
        kind: 'ondevice',
        installed,
        ready,
        hint: ready ? undefined : onDeviceHint(installed, kind),
      })
    }
  }

  return { kind, selectedId, options }
}

export async function resolveSpeechProvidersView(
  kind: SpeechProviderKind,
  deps: {
    loadCatalog?: () => Promise<SpeechCatalogView | null>
    refreshNative?: () => SpeechOnDevicePrefs
  } = {},
): Promise<SpeechProvidersView> {
  const refreshNative = deps.refreshNative ?? refreshSpeechOnDevicePrefsFromNative
  const loadCatalog = deps.loadCatalog ?? loadSpeechTestCatalog
  const prefs = refreshNative()
  const catalog = await loadCatalog()
  return buildSpeechProvidersView(kind, prefs, catalog)
}

export async function selectSpeechProvider(
  kind: SpeechProviderKind,
  pluginId: string,
  deps: {
    sync?: () => Promise<unknown>
    loadCatalog?: () => Promise<SpeechCatalogView | null>
    refreshNative?: () => SpeechOnDevicePrefs
  } = {},
): Promise<SpeechProvidersView> {
  const prefs = (deps.refreshNative ?? refreshSpeechOnDevicePrefsFromNative)()
  const cloudId = kind === 'asr' ? SPEECH_ASR_CLOUD_ID : SPEECH_TTS_CLOUD_ID
  const trimmed = String(pluginId || '').trim()
  if (!trimmed) {
    throw new Error(
      kind === 'asr'
        ? t('settings.speech.testAsrUnavailable')
        : t('settings.speech.testTtsUnavailable'),
    )
  }

  if (trimmed === cloudId) {
    saveSpeechOnDevicePrefs(
      kind === 'asr'
        ? { speechAsrPluginId: cloudId, pinLocalAsr: false }
        : { speechTtsPluginId: cloudId, pinLocalTts: false },
    )
  } else if (kind === 'asr' && isOnDeviceAsrPluginId(trimmed)) {
    if (!onDeviceLocalToolsEnabled()) {
      throw new Error(t('settings.speech.testAsrUnavailable'))
    }
    if (!prefs.installedPackIds.includes(trimmed)) {
      throw new Error(t('settings.speech.testAsrNeedDownload'))
    }
    saveSpeechOnDevicePrefs({ speechAsrPluginId: trimmed, pinLocalAsr: true })
  } else if (kind === 'tts' && isOnDeviceTtsPluginId(trimmed)) {
    if (!onDeviceLocalToolsEnabled()) {
      throw new Error(t('settings.speech.testTtsUnavailable'))
    }
    if (!prefs.installedPackIds.includes(trimmed)) {
      throw new Error(t('settings.speech.testTtsNeedDownload'))
    }
    saveSpeechOnDevicePrefs({ speechTtsPluginId: trimmed, pinLocalTts: true })
  } else if (kind === 'tts' && isSystemTtsPluginId(trimmed)) {
    if (!speechTtsBackendShipped(trimmed)) {
      throw new Error(t('settings.speech.testTtsUnavailable'))
    }
    saveSpeechOnDevicePrefs({ speechTtsPluginId: trimmed, pinLocalTts: false })
  } else {
    throw new Error(`未知语音供应商：${trimmed}`)
  }

  const sync = deps.sync ?? syncHostSpeechToGatewayIfReady
  await sync()
  return resolveSpeechProvidersView(kind, {
    loadCatalog: deps.loadCatalog,
    refreshNative: deps.refreshNative,
  })
}
