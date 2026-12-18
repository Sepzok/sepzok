/**
 * On-device speech inference:
 * - Android: SepzokAndroid.pluginCall(speech engine plugin). Call on the injected object — do not extract.
 * - iOS / browser: WASM host (engine in www or downloaded; packs downloadable).
 */
import { onDeviceLocalToolsEnabled } from '../../../../src/lib/distribution/mode.ts'
// Leaf module. The hostCapabilityMesh barrel is still initializing when this file loads.
import { registerLocalHostSlotProbe } from '../../../../src/lib/meshBridge.ts'
import { callHostCapability, resolveMineSlot } from '../../../../src/lib/meshBridge.ts'
import { invokeNativeHostRpc } from '../../../../src/lib/nativeHostBridge.ts'
import {
  canUseBrowserSpeechInfer,
  prefersNativeSpeechInfer,
} from './browserCapable.ts'
import { browserSpeechInferRpc } from './browserHost.ts'
import { addHostCustomEventListener } from '../../../../src/lib/bridgeChannel.ts'
import { t } from '../../../../src/lib/i18n/runtime.ts'
import { parseOnDeviceBridgeError } from '../../../../src/lib/ondevice/testError.ts'
import { logOnDeviceSpeechRpc } from '../../../../src/lib/ondevice/runtimeLog.ts'
import { loadSpeechIoPrefs } from '../../../../src/lib/speech/ioPrefs.ts'
import { isSpeechEngineBusyError } from '../../../../src/lib/speech/surfaceErrors.ts'
import { getSpeechPack, isSpeechPackPublished } from './packs.ts'
import {
  selectedOnDeviceAsrPackId,
  selectedOnDeviceTtsPackId,
} from './prefs.ts'
import {
  SPEECH_ENGINE_PACK_ID,
  type SpeechEngineStatus,
} from './engine.ts'
import {
  EMOTION_ENGINE_PACK_ID,
  isEmotionEnginePackId,
} from './emotionEngine.ts'

export const SPEECH_ONDEVICE_NATIVE_EVENT = 'sepzok-speech-ondevice-native'

export type SpeechInferNativeEvent = {
  event: 'progress' | 'done' | 'error' | 'status' | 'speak' | 'recognize' | 'load' | 'playback'
  phase?: 'chunk' | 'done' | 'error' | 'ended' | 'stopped'
  requestId?: string
  packId?: string
  received?: number
  total?: number
  error?: string
  code?: string
  detail?: string
  text?: string
  audioChunk?: string
  mimeType?: string
  played?: boolean
  loadedAsrPackId?: string
  loadedTtsPackId?: string
  asrStuck?: boolean
  ttsStuck?: boolean
  asrBusy?: boolean
  ttsBusy?: boolean
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    code?: string
    detail?: string
    text?: string
    audioBase64?: string
    mimeType?: string
    played?: boolean
    playing?: boolean
    packs?: unknown
    loadedAsrPackId?: string
    loadedTtsPackId?: string
    asrStuck?: boolean
    ttsStuck?: boolean
    asrBusy?: boolean
    ttsBusy?: boolean
    available?: boolean
    linked?: boolean
    installed?: boolean
    version?: string
    abi?: string
    bytes?: number
    started?: boolean
    requestId?: string
  }
}

export type SpeechOnDeviceRuntimeStatus = {
  installedPackIds: string[]
  loadedAsrPackId: string
  loadedTtsPackId: string
  asrStuck: boolean
  ttsStuck: boolean
  asrBusy: boolean
  ttsBusy: boolean
}

export function parseSpeechRuntimeStatus(
  body: Record<string, unknown>,
): SpeechOnDeviceRuntimeStatus {
  const packs = body.packs
  const installedPackIds = Array.isArray(packs)
    ? packs.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : []
  return {
    installedPackIds,
    loadedAsrPackId:
      typeof body.loadedAsrPackId === 'string' ? body.loadedAsrPackId.trim() : '',
    loadedTtsPackId:
      typeof body.loadedTtsPackId === 'string' ? body.loadedTtsPackId.trim() : '',
    asrStuck: Boolean(body.asrStuck),
    ttsStuck: Boolean(body.ttsStuck),
    asrBusy: Boolean(body.asrBusy),
    ttsBusy: Boolean(body.ttsBusy),
  }
}

export function canUseOnDeviceSpeechInfer(): boolean {
  return (
    onDeviceLocalToolsEnabled() &&
    (prefersNativeSpeechInfer() || canUseBrowserSpeechInfer())
  )
}

/** Local speechInferRpc only — packs / load / download stay on this device. */
export function callLocalSpeechInferRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const startedAt = Date.now()
  if (prefersNativeSpeechInfer()) {
    const raw = invokeNativeHostRpc('speechInferRpc', method, JSON.stringify(body))
    if (raw == null) {
      const env = { ok: false, status: 501, body: { error: 'speechInferRpc unavailable' } }
      logOnDeviceSpeechRpc(method, body, env, startedAt)
      return env
    }
    try {
      const parsed = JSON.parse(raw) as RpcEnvelope
      if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
        const env = { ok: false, status: 500, body: { error: 'invalid envelope' } }
        logOnDeviceSpeechRpc(method, body, env, startedAt)
        return env
      }
      if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
      logOnDeviceSpeechRpc(method, body, parsed, startedAt)
      return parsed
    } catch {
      const env = { ok: false, status: 500, body: { error: 'bridge call failed' } }
      logOnDeviceSpeechRpc(method, body, env, startedAt)
      return env
    }
  }
  if (canUseBrowserSpeechInfer()) {
    const parsed = browserSpeechInferRpc(method, body)
    logOnDeviceSpeechRpc(method, body, parsed, startedAt)
    return parsed
  }
  const env = { ok: false, status: 501, body: { error: 'speechInferRpc unavailable' } }
  logOnDeviceSpeechRpc(method, body, env, startedAt)
  return env
}

/** Local admin RPC (packs / load / download). Recognize uses mesh via onDeviceRecognizeWav. */
export function callSpeechInferRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  return callLocalSpeechInferRpc(method, body)
}

/** True when this device can run ASR without mine-peer host-rpc. */
export function isLocalSpeechAsrTrulyReady(): boolean {
  if (!canUseOnDeviceSpeechInfer()) return false
  const env = callLocalSpeechInferRpc('status', {})
  if (!env.ok) return false
  if (env.body.linked === false) return false
  return true
}

export class OnDeviceSpeechError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(message: string, code = 'ondevice_speech', detail?: string) {
    super(message)
    this.name = 'OnDeviceSpeechError'
    this.code = code
    if (detail) this.detail = detail
  }
}

export function isUnknownSpeechInferMethod(env: {
  ok: boolean
  body: { code?: string; error?: string }
}): boolean {
  if (env.ok) return false
  const code = typeof env.body.code === 'string' ? env.body.code : ''
  const error = typeof env.body.error === 'string' ? env.body.error : ''
  return code === 'unknown_method' || /未知语音推理方法/.test(error)
}

function throwFrom(env: RpcEnvelope): never {
  const parsed = parseOnDeviceBridgeError(
    env.body,
    t('settings.speech.downloadFailed'),
    'ondevice_speech',
  )
  throw new OnDeviceSpeechError(parsed.message, parsed.code, parsed.detail)
}

/** `null` when the native `packs` RPC is unavailable or failed — do not treat as empty. */
export function listOnDeviceSpeechPacksFromNative(): string[] | null {
  return readOnDeviceSpeechRuntimeStatus()?.installedPackIds ?? null
}

export function readOnDeviceSpeechRuntimeStatus(): SpeechOnDeviceRuntimeStatus | null {
  if (!canUseOnDeviceSpeechInfer()) return null
  const env = callSpeechInferRpc('packs')
  if (!env.ok) return null
  return parseSpeechRuntimeStatus(env.body)
}

export function readOnDeviceSpeechEngineStatus(): SpeechEngineStatus | null {
  if (!canUseOnDeviceSpeechInfer()) return null
  const env = callSpeechInferRpc('engine')
  if (!env.ok) return null
  return {
    linked: Boolean(env.body.linked),
    installed: Boolean(env.body.installed),
    version: typeof env.body.version === 'string' ? env.body.version : '',
    abi: typeof env.body.abi === 'string' ? env.body.abi : '',
    available: Boolean(env.body.available),
    bytes: typeof env.body.bytes === 'number' ? env.body.bytes : 0,
  }
}

export function startOnDeviceSpeechEngineDownload(): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('downloadEngine')
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceSpeechEngineDownload(): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('cancelEngineDownload')
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceSpeechEngine(): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('removeEngine')
  if (!env.ok) throwFrom(env)
}

export function isSpeechEnginePackId(packId: string | undefined): boolean {
  return packId === SPEECH_ENGINE_PACK_ID
}

export { EMOTION_ENGINE_PACK_ID, isEmotionEnginePackId }

export function startOnDeviceEmotionEngineDownload(): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('download', { packId: EMOTION_ENGINE_PACK_ID })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceEmotionEngine(): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('remove', { packId: EMOTION_ENGINE_PACK_ID })
  if (!env.ok) throwFrom(env)
}

export function startOnDeviceSpeechDownload(packId: string): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const pack = getSpeechPack(packId)
  if (!pack) throw new OnDeviceSpeechError(t('settings.speech.downloadFailed'), 'unknown_pack')
  if (!isSpeechPackPublished(pack)) {
    throw new OnDeviceSpeechError(t('settings.speech.unpublished'), 'missing_source')
  }
  const env = callSpeechInferRpc('download', { packId })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceSpeechPack(packId: string): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('remove', { packId })
  if (!env.ok) throwFrom(env)
}

export async function loadOnDeviceSpeechPack(
  packId: string,
): Promise<SpeechOnDeviceRuntimeStatus> {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const started = callSpeechInferRpc('loadAsync', { packId })
  if (started.ok && started.body.started === true) {
    const requestId =
      typeof started.body.requestId === 'string' ? started.body.requestId : ''
    return waitForSpeechJob(requestId, 'load', (ev) =>
      parseSpeechRuntimeStatus(ev as unknown as Record<string, unknown>),
    )
  }
  const env = callSpeechInferRpc('load', { packId })
  if (!env.ok) throwFrom(env)
  return parseSpeechRuntimeStatus(env.body)
}

export function unloadOnDeviceSpeechPack(packId: string): SpeechOnDeviceRuntimeStatus {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('unload', { packId })
  if (!env.ok) throwFrom(env)
  return parseSpeechRuntimeStatus(env.body)
}

export function cancelOnDeviceSpeechDownload(packId: string): void {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  const env = callSpeechInferRpc('cancelDownload', { packId })
  if (!env.ok) throwFrom(env)
}

export async function onDeviceRecognizeWav(input: {
  audioBase64: string
  format?: string
  sampleRate?: number
  packId?: string
}): Promise<{ text: string; deviceName?: string }> {
  const payload = {
    audioBase64: input.audioBase64,
    format: input.format || 'wav',
    sampleRate: input.sampleRate || 16_000,
    packId: input.packId || selectedOnDeviceAsrPackId(),
    presenceLevel: loadSpeechIoPrefs().asrPresenceLevel,
    presenceCeil: loadSpeechIoPrefs().asrPresenceCeil,
  }
  // Resolve once via catalog; adapters do not call requestMineDevicePick.
  const target = await resolveMineSlot('speech.asr')
  if (target.kind === 'local') {
    const started = callLocalSpeechInferRpc('recognizeAsync', payload)
    if (started.ok && started.body.started === true) {
      const requestId =
        typeof started.body.requestId === 'string' ? started.body.requestId : ''
      const out = await waitForSpeechJob(requestId, 'recognize', (ev) => ({
        text: typeof ev.text === 'string' ? ev.text : '',
      }))
      return { ...out, deviceName: target.deviceName }
    }
    const local = callLocalSpeechInferRpc('recognize', payload)
    if (!local.ok) throwFrom(local)
    return {
      text: typeof local.body.text === 'string' ? local.body.text : '',
      deviceName: target.deviceName,
    }
  }
  // Remote mine device: oneshot recognize only — events do not stream back here.
  const env = await callHostCapability({
    id: 'speech.asr',
    method: 'recognize',
    body: payload,
    target: target.origin,
  })
  if (!env.ok) throwFrom(env as RpcEnvelope)
  return {
    text: typeof env.body.text === 'string' ? env.body.text : '',
    deviceName: target.deviceName,
  }
}

registerLocalHostSlotProbe('speech.asr', isLocalSpeechAsrTrulyReady)

function waitForSpeechJob<T>(
  requestId: string,
  event: 'speak' | 'recognize' | 'load',
  onDone: (ev: SpeechInferNativeEvent, audioBase64: string) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let audioBase64 = ''
    const unsub = subscribeOnDeviceSpeechNative((ev) => {
      if (ev.event !== event) return
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.phase === 'chunk' && typeof ev.audioChunk === 'string') {
        audioBase64 += ev.audioChunk
        return
      }
      if (ev.phase === 'done') {
        unsub()
        try {
          resolve(onDone(ev, audioBase64))
        } catch (err) {
          reject(err)
        }
        return
      }
      if (ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(
          ev,
          t('settings.speech.downloadFailed'),
          'ondevice_speech',
        )
        reject(new OnDeviceSpeechError(parsed.message, parsed.code, parsed.detail))
      }
    })
  })
}

let speakTail: Promise<void> = Promise.resolve()

const ENGINE_BUSY_RETRY_MS = [200, 400, 800, 1600] as const

function enqueueSpeak<T>(fn: () => Promise<T>): Promise<T> {
  const run = speakTail.then(fn, fn)
  speakTail = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export async function retryWhenEngineBusy<T>(
  fn: () => Promise<T>,
  delays: readonly number[] = ENGINE_BUSY_RETRY_MS,
): Promise<T> {
  let last: unknown
  for (let i = 0; i <= delays.length; i++) {
    try {
      return await fn()
    } catch (err) {
      last = err
      if (!isSpeechEngineBusyError(err) || i === delays.length) throw err
      await sleep(delays[i] ?? 0)
    }
  }
  throw last instanceof Error ? last : new Error(String(last ?? 'engine_busy'))
}

export type OnDeviceSpeakResult = {
  audioBase64: string
  mimeType: string
  played?: boolean
}

export async function onDeviceSpeak(input: {
  text: string
  speaker?: string
  emotion?: string
  speed?: number
  packId?: string
  play?: boolean
}): Promise<OnDeviceSpeakResult> {
  if (!canUseOnDeviceSpeechInfer()) {
    throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
  }
  return enqueueSpeak(() => retryWhenEngineBusy(() => speakOnDeviceNow(input)))
}

function speakResultFromNative(
  played: boolean,
  audioBase64: string,
  mimeType: string,
): OnDeviceSpeakResult {
  if (played) {
    return { audioBase64: '', mimeType, played: true }
  }
  if (!audioBase64) {
    throw new OnDeviceSpeechError(t('settings.speech.downloadFailed'), 'empty_audio')
  }
  return { audioBase64, mimeType }
}

function speakOnDeviceNow(input: {
  text: string
  speaker?: string
  emotion?: string
  speed?: number
  packId?: string
  play?: boolean
}): Promise<OnDeviceSpeakResult> {
  const payload = {
    text: input.text,
    speaker: input.speaker,
    emotion: input.emotion,
    speed: input.speed,
    packId: input.packId || selectedOnDeviceTtsPackId(),
    play: input.play === true,
  }
  const started = callSpeechInferRpc('speakAsync', payload)
  if (started.ok && started.body.started === true) {
    const requestId =
      typeof started.body.requestId === 'string' ? started.body.requestId : ''
    return waitForSpeechJob(requestId, 'speak', (ev, audioBase64) =>
      speakResultFromNative(
        ev.played === true,
        audioBase64,
        typeof ev.mimeType === 'string' && ev.mimeType ? ev.mimeType : 'audio/wav',
      ),
    )
  }
  if (!isUnknownSpeechInferMethod(started)) throwFrom(started)
  const env = callSpeechInferRpc('speak', payload)
  if (!env.ok) throwFrom(env)
  return Promise.resolve(
    speakResultFromNative(
      env.body.played === true,
      typeof env.body.audioBase64 === 'string' ? env.body.audioBase64 : '',
      typeof env.body.mimeType === 'string' && env.body.mimeType
        ? env.body.mimeType
        : 'audio/wav',
    ),
  )
}

export function stopOnDeviceSpeechPlayback(): void {
  if (!canUseOnDeviceSpeechInfer()) return
  const env = callSpeechInferRpc('stopPlay')
  if (!env.ok && !isUnknownSpeechInferMethod(env)) {
    /* old APKs have no stopPlay; ignore */
  }
}

/** `null` when the APK has no playStatus (treat as still playing). */
export function isOnDeviceSpeechPlaybackActive(): boolean | null {
  if (!canUseOnDeviceSpeechInfer()) return null
  const env = callSpeechInferRpc('playStatus')
  if (!env.ok) return isUnknownSpeechInferMethod(env) ? null : false
  return env.body.playing === true
}

export function subscribeOnDeviceSpeechNative(
  listener: (event: SpeechInferNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<SpeechInferNativeEvent>).detail
    if (!detail || typeof detail !== 'object' || !('event' in detail)) return
    listener(detail)
  }
  return addHostCustomEventListener(SPEECH_ONDEVICE_NATIVE_EVENT, onEvent)
}
