/**
 * Shipping builds that omit the on-device speech engine resolve here.
 */
import { t } from '../../i18n/runtime.ts'
import { SPEECH_ENGINE_PACK_ID } from '../speechBridge.generated.ts'
import { EMOTION_ENGINE_PACK_ID, isEmotionEnginePackId } from '../speechBridge.generated.ts'

export const SPEECH_ONDEVICE_NATIVE_EVENT = 'sepzok-speech-ondevice-native'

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

export type SpeechOnDeviceRuntimeStatus = {
  installedPackIds: string[]
  loadedAsrPackId: string
  loadedTtsPackId: string
  asrStuck: boolean
  ttsStuck: boolean
  asrBusy: boolean
  ttsBusy: boolean
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: { code?: string; error?: string }
}

function missing(): never {
  throw new OnDeviceSpeechError(t('settings.speech.androidOnly'), 'not_android')
}

function unavailable(): RpcEnvelope {
  return { ok: false, status: 501, body: { error: 'speechInferRpc unavailable' } }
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
    loadedAsrPackId: typeof body.loadedAsrPackId === 'string' ? body.loadedAsrPackId.trim() : '',
    loadedTtsPackId: typeof body.loadedTtsPackId === 'string' ? body.loadedTtsPackId.trim() : '',
    asrStuck: Boolean(body.asrStuck),
    ttsStuck: Boolean(body.ttsStuck),
    asrBusy: Boolean(body.asrBusy),
    ttsBusy: Boolean(body.ttsBusy),
  }
}

export function canUseOnDeviceSpeechInfer(): boolean {
  return false
}

export function callLocalSpeechInferRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): RpcEnvelope {
  return unavailable()
}

export function callSpeechInferRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  return callLocalSpeechInferRpc(method, body)
}

export function isLocalSpeechAsrTrulyReady(): boolean {
  return false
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

export function listOnDeviceSpeechPacksFromNative(): string[] | null {
  return null
}

export function readOnDeviceSpeechRuntimeStatus(): SpeechOnDeviceRuntimeStatus | null {
  return null
}

export function readOnDeviceSpeechEngineStatus(): null {
  return null
}

export function startOnDeviceSpeechEngineDownload(): void {
  missing()
}

export function cancelOnDeviceSpeechEngineDownload(): void {
  missing()
}

export function removeOnDeviceSpeechEngine(): void {
  missing()
}

export function isSpeechEnginePackId(packId: string | undefined): boolean {
  return packId === SPEECH_ENGINE_PACK_ID
}

export { EMOTION_ENGINE_PACK_ID, isEmotionEnginePackId }

export function startOnDeviceEmotionEngineDownload(): void {
  missing()
}

export function removeOnDeviceEmotionEngine(): void {
  missing()
}

export function startOnDeviceSpeechDownload(_packId: string): void {
  missing()
}

export function removeOnDeviceSpeechPack(_packId: string): void {
  missing()
}

export async function loadOnDeviceSpeechPack(_packId: string): Promise<SpeechOnDeviceRuntimeStatus> {
  missing()
}

export function unloadOnDeviceSpeechPack(_packId: string): SpeechOnDeviceRuntimeStatus {
  missing()
}

export function cancelOnDeviceSpeechDownload(_packId: string): void {
  missing()
}

export async function onDeviceRecognizeWav(_input: unknown): Promise<never> {
  missing()
}

export async function retryWhenEngineBusy<T>(run: () => Promise<T>): Promise<T> {
  return run()
}

export async function onDeviceSpeak(_input: unknown): Promise<never> {
  missing()
}

export function stopOnDeviceSpeechPlayback(): void {}

export function isOnDeviceSpeechPlaybackActive(): boolean | null {
  return null
}

export function subscribeOnDeviceSpeechNative(_listener: (event: { event: string; packId?: string }) => void): () => void {
  return () => {}
}
