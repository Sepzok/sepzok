import {
  assertPointsAvailable,
  isPointsUnavailableError,
} from '../cloud/pointsSpendGuard.ts'
import {
  fetchSpeechCatalog,
  getCloudSessionToken,
  isCloudEnabled,
} from '../cloud/index.ts'
import {
  reportCapabilityTestFailure,
  type CapabilityTestRoute,
} from '../diagnostics/capabilityTestReport.ts'
import { t } from '../i18n/runtime.ts'
import { bytesToBase64 } from './audioCodec.ts'
import {
  invokeHostSpeechRecognize,
  invokeHostSpeechSynthesis,
} from './speechBridge.generated.ts'
import {
  isOnDeviceAsrPluginId,
  isOnDeviceTtsPluginId,
} from './ondevice/ids.ts'
import { isEmotionRuntimePack } from './speechBridge.generated.ts'
import { SPEECH_ENGINE_BYTES } from './speechBridge.generated.ts'
import {
  canUseOnDeviceSpeechInfer,
  readOnDeviceSpeechEngineStatus,
} from './speechBridge.generated.ts'
import {
  isOnDeviceAsrReady,
  isOnDeviceTtsReady,
  loadSpeechOnDevicePrefs,
  type SpeechOnDevicePrefs,
} from './speechBridge.generated.ts'
import {
  speechAsrRouteMode,
  speechTtsRouteMode,
  type SpeechRouteMode,
} from './speechBridge.generated.ts'
import { encodeWavPcmS16le } from './speechBridge.generated.ts'
import { formatSpeechInvokeError } from './surfaceErrors.ts'
import { appendOnDeviceRuntimeLog } from '../ondevice/runtimeLog.ts'
import {
  isSpeechAsrReady,
  type SpeechCatalogView,
} from './voiceComposer.ts'

export type SpeechTestAvailability = {
  asr: boolean
  tts: boolean
  asrBlocked?: string
  ttsBlocked?: string
}

export type SpeechCloudLogin = {
  enabled: boolean
  hasSession: boolean
}

export type HostAsrTestResult = {
  text: string
  asrResourceId?: string
}

export type HostTtsTestResult = {
  dataUrl: string
  mimeType: string
  speaker?: string
  ttsResourceId?: string
}

function speechTestRoute(mode: SpeechRouteMode): CapabilityTestRoute {
  if (mode === 'ondevice' || mode === 'ondevice_missing') return 'ondevice'
  return 'cloud'
}

function asrTestTarget(
  prefs: SpeechOnDevicePrefs,
  pluginId?: string,
): { route: CapabilityTestRoute; missing: boolean } {
  if (pluginId) {
    if (isOnDeviceAsrPluginId(pluginId)) {
      return {
        route: 'ondevice',
        missing: !prefs.installedPackIds.includes(pluginId),
      }
    }
    return { route: 'cloud', missing: false }
  }
  const mode = speechAsrRouteMode(prefs)
  return { route: speechTestRoute(mode), missing: mode === 'ondevice_missing' }
}

function ttsTestTarget(
  prefs: SpeechOnDevicePrefs,
  pluginId?: string,
): { route: CapabilityTestRoute; missing: boolean } {
  if (pluginId) {
    if (isOnDeviceTtsPluginId(pluginId)) {
      return {
        route: 'ondevice',
        missing: !prefs.installedPackIds.includes(pluginId),
      }
    }
    return { route: 'cloud', missing: false }
  }
  const mode = speechTtsRouteMode(prefs)
  return { route: speechTestRoute(mode), missing: mode === 'ondevice_missing' }
}

function reportSpeechTestFailure(
  err: unknown,
  kind: 'asr' | 'tts',
  route: CapabilityTestRoute,
  uiMessage?: string,
): void {
  reportCapabilityTestFailure(err, {
    area: kind === 'tts' ? 'speech-tts' : 'speech-asr',
    source: 'settings',
    route,
    uiMessage,
  })
}

/** Empty ASR result after a successful invoke — still worth journaling. */
export function reportSpeechAsrEmptyResult(): void {
  reportCapabilityTestFailure(new Error('speech_asr_empty_result'), {
    area: 'speech-asr',
    source: 'settings',
    route: speechTestRoute(speechAsrRouteMode()),
    uiMessage: t('settings.speech.testAsrEmpty'),
  })
}

function routeBlockedHint(mode: SpeechRouteMode, kind: 'asr' | 'tts'): string {
  if (mode === 'ondevice_missing') {
    return kind === 'asr'
      ? t('settings.speech.testAsrNeedDownload')
      : t('settings.speech.testTtsNeedDownload')
  }
  return ''
}

function onDeviceEngineBlockedHint(): string | undefined {
  if (!canUseOnDeviceSpeechInfer()) return undefined
  const engine = readOnDeviceSpeechEngineStatus()
  if (engine?.installed) return undefined
  return t('settings.speech.testEngineNeedDownload', {
    mb: String(Math.max(1, Math.round((engine?.bytes || SPEECH_ENGINE_BYTES) / (1024 * 1024)))),
  })
}

export function resolveSpeechTestAvailability(
  prefs: SpeechOnDevicePrefs = loadSpeechOnDevicePrefs(),
  catalog: SpeechCatalogView | null = null,
  login: SpeechCloudLogin = {
    enabled: isCloudEnabled(),
    hasSession: Boolean(getCloudSessionToken()),
  },
): SpeechTestAvailability {
  const asrMode = speechAsrRouteMode(prefs)
  const ttsMode = speechTtsRouteMode(prefs)
  let asrBlocked = routeBlockedHint(asrMode, 'asr')
  let ttsBlocked = routeBlockedHint(ttsMode, 'tts')

  let asr = false
  if (!asrBlocked) {
    const engineBlocked = asrMode === 'ondevice' ? onDeviceEngineBlockedHint() : undefined
    if (engineBlocked) {
      asrBlocked = engineBlocked
    } else if (asrMode === 'ondevice') {
      asr = isOnDeviceAsrReady(prefs) && canUseOnDeviceSpeechInfer()
    } else if (login.enabled && login.hasSession) {
      asr = isSpeechAsrReady(catalog)
    }
  }

  let tts = false
  if (!ttsBlocked) {
    const engineBlocked =
      ttsMode === 'ondevice' && !isEmotionRuntimePack(prefs.speechTtsPluginId)
        ? onDeviceEngineBlockedHint()
        : undefined
    if (engineBlocked) {
      ttsBlocked = engineBlocked
    } else if (ttsMode === 'ondevice') {
      tts = isOnDeviceTtsReady(prefs) && canUseOnDeviceSpeechInfer()
    } else if (login.enabled && login.hasSession) {
      tts = Boolean(catalog?.configured && catalog.tts)
    }
  }

  return {
    asr,
    tts,
    asrBlocked: asrBlocked || (!asr ? t('settings.speech.testAsrUnavailable') : undefined),
    ttsBlocked: ttsBlocked || (!tts ? t('settings.speech.testTtsUnavailable') : undefined),
  }
}

export async function loadSpeechTestCatalog(): Promise<SpeechCatalogView | null> {
  if (!isCloudEnabled() || !getCloudSessionToken()) return null
  try {
    return await fetchSpeechCatalog()
  } catch {
    return null
  }
}

export function speechAsrTestModelLabel(input: {
  asrResourceId?: string
  catalog?: SpeechCatalogView | null
  prefs?: SpeechOnDevicePrefs
}): string {
  const fromCall = String(input.asrResourceId || '').trim()
  if (fromCall) return fromCall
  const fromCatalog = String(input.catalog?.asrResourceId || '').trim()
  if (fromCatalog) return fromCatalog
  const prefs = input.prefs ?? loadSpeechOnDevicePrefs()
  const mode = speechAsrRouteMode(prefs)
  if (mode === 'ondevice' || mode === 'ondevice_missing') {
    return prefs.speechAsrPluginId
  }
  return `${t('settings.speech.cloudAsrTitle')} speech-asr`
}

export function speechTtsTestModelLabel(input: {
  ttsResourceId?: string
  catalog?: SpeechCatalogView | null
  prefs?: SpeechOnDevicePrefs
}): string {
  const fromCall = String(input.ttsResourceId || '').trim()
  if (fromCall) return fromCall
  const fromCatalog = String(input.catalog?.ttsResourceId || '').trim()
  if (fromCatalog) return fromCatalog
  const prefs = input.prefs ?? loadSpeechOnDevicePrefs()
  const mode = speechTtsRouteMode(prefs)
  if (mode === 'ondevice' || mode === 'ondevice_missing') {
    return prefs.speechTtsPluginId
  }
  return `${t('settings.speech.cloudTtsTitle')} speech-tts`
}

export function speechTtsTestVoiceLabel(input: {
  speaker?: string
  catalog?: SpeechCatalogView | null
}): string {
  const speaker = String(input.speaker || '').trim()
  if (speaker) {
    const labeled = input.catalog?.speakers?.find((row) => row.id === speaker)
    return labeled?.label || speaker
  }
  const fallback = String(input.catalog?.defaultSpeaker || '').trim()
  return fallback || t('settings.speech.voiceCurrent')
}

export function formatSpeechAsrTestOk(model: string, text: string): string {
  return t('settings.speech.testAsrOk', { model, text })
}

export function formatSpeechAsrTestFail(model: string, error: string): string {
  return t('settings.speech.testAsrFail', { model, error })
}

export function formatSpeechTtsTestOk(voice: string, model: string): string {
  return t('settings.speech.testTtsOk', { voice, model })
}

export function formatSpeechTtsTestFail(
  voice: string,
  model: string,
  error: string,
): string {
  return t('settings.speech.testTtsFail', { voice, model, error })
}

/** Short bursty tone that passes the host ASR presence gate. */
export function buildSpeechAsrProbeWav(): {
  audioBase64: string
  format: 'wav'
  sampleRate: number
} {
  const sampleRate = 16_000
  const n = Math.round(sampleRate * 0.45)
  const samples = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const time = i / sampleRate
    const envelope = Math.sin(2 * Math.PI * 7 * time) ** 2
    const tone = Math.sin(2 * Math.PI * 220 * time) * 0.4 * envelope
    samples[i] = Math.max(-32767, Math.min(32767, Math.round(tone * 32767)))
  }
  return {
    audioBase64: bytesToBase64(encodeWavPcmS16le(samples, sampleRate)),
    format: 'wav',
    sampleRate,
  }
}

export async function hostTestRecognizeWav(input: {
  audioBase64: string
  format?: string
  sampleRate?: number
  pluginId?: string
}): Promise<HostAsrTestResult> {
  const prefs = loadSpeechOnDevicePrefs()
  const { route, missing } = asrTestTarget(prefs, input.pluginId)
  if (missing) {
    const err = new Error(t('settings.speech.testAsrNeedDownload'))
    appendOnDeviceRuntimeLog({
      kind: 'asr',
      level: 'e',
      message: `test blocked ${err.message}`,
    })
    reportSpeechTestFailure(err, 'asr', route)
    throw err
  }

  appendOnDeviceRuntimeLog({
    kind: 'asr',
    message: `test start route=${route}`,
  })
  try {
    if (route === 'cloud') assertPointsAvailable({ surface: 'chat', official: true })
    const data = await invokeHostSpeechRecognize(
      {
        audioBase64: input.audioBase64,
        format: input.format || 'wav',
        sampleRate: input.sampleRate || 16_000,
        skipPresence: Boolean(input.pluginId),
      },
      { preferredProviderId: input.pluginId },
    )
    appendOnDeviceRuntimeLog({
      kind: 'asr',
      message: `test ok chars=${data.text.trim().length}`,
    })
    return {
      text: data.text,
      asrResourceId: data.asrResourceId,
    }
  } catch (err) {
    if (isPointsUnavailableError(err)) throw err
    const friendly = formatSpeechInvokeError(err, 'asr')
    appendOnDeviceRuntimeLog({
      kind: 'asr',
      level: 'e',
      message: `test fail ${friendly}`,
    })
    reportSpeechTestFailure(err, 'asr', route, friendly)
    throw new Error(friendly)
  }
}

let lastTestSpeakRevoke: (() => void) | null = null

export function revokeHostTestSpeakUrl(): void {
  lastTestSpeakRevoke?.()
  lastTestSpeakRevoke = null
}

export async function hostTestSpeak(
  text: string,
  speaker?: string,
  extras: {
    emotion?: string
    style?: string
    speed?: number
    pluginId?: string
  } = {},
): Promise<HostTtsTestResult> {
  const trimmed = String(text || '').trim()
  if (!trimmed) {
    const err = new Error(t('settings.speech.testTtsNeedText'))
    reportSpeechTestFailure(err, 'tts', speechTestRoute(speechTtsRouteMode()))
    throw err
  }

  const prefs = loadSpeechOnDevicePrefs()
  const { route, missing } = ttsTestTarget(prefs, extras.pluginId)
  if (missing) {
    const err = new Error(t('settings.speech.testTtsNeedDownload'))
    appendOnDeviceRuntimeLog({
      kind: 'tts',
      level: 'e',
      message: `test blocked ${err.message}`,
    })
    reportSpeechTestFailure(err, 'tts', route)
    throw err
  }

  appendOnDeviceRuntimeLog({
    kind: 'tts',
    message: `test start route=${route} chars=${trimmed.length}`,
  })
  try {
    if (route === 'cloud') assertPointsAvailable({ surface: 'chat', official: true })
    const data = await invokeHostSpeechSynthesis(
      {
        text: trimmed,
        speaker: speaker?.trim() || undefined,
        emotion: extras.emotion?.trim() || undefined,
        style: extras.style?.trim() || undefined,
        speed: extras.speed,
      },
      { preferredProviderId: extras.pluginId },
    )
    const mime = data.mimeType || 'audio/wav'
    appendOnDeviceRuntimeLog({
      kind: 'tts',
      message: `test ok mime=${mime}`,
    })
    const { createPlayableAudioUrl } = await import('./audioCodecHost.ts')
    const playable = await createPlayableAudioUrl(data.audioBase64, mime)
    revokeHostTestSpeakUrl()
    lastTestSpeakRevoke = playable.revoke
    return {
      dataUrl: playable.url,
      mimeType: mime,
      speaker: data.speaker || speaker?.trim() || undefined,
      ttsResourceId: data.ttsResourceId,
    }
  } catch (err) {
    if (isPointsUnavailableError(err)) throw err
    const friendly = formatSpeechInvokeError(err, 'tts')
    appendOnDeviceRuntimeLog({
      kind: 'tts',
      level: 'e',
      message: `test fail ${friendly}`,
    })
    reportSpeechTestFailure(err, 'tts', route, friendly)
    throw new Error(friendly)
  }
}
