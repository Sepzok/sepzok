/**
 * Shipping builds that omit the on-device chat engine resolve here.
 * Presence checks report the engine is absent. Actions fail instead of calling the native bridge.
 */
import { t } from '../../i18n/runtime.ts'
import {
  LLM_ENGINE_PACK_ID,
  isLlmEnginePackId,
} from './engine.ts'
import {
  isNativeLlmEnginePackId,
  isOnDeviceLlmNativeEnginePackId,
} from './nativeEngines.ts'

export const LLM_ONDEVICE_NATIVE_EVENT = 'sepzok-llm-ondevice-native'

export type LlmOnDeviceNativeEvent = {
  event: string
  phase?: string
  requestId?: string
  packId?: string
  modelId?: string
  text?: string
}

export class OnDeviceLlmError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(message: string, code = 'ondevice_llm', detail?: string) {
    super(message)
    this.name = 'OnDeviceLlmError'
    this.code = code
    if (detail) this.detail = detail
  }
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

function missing(): never {
  throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
}

function unavailable(): RpcEnvelope {
  return { ok: false, status: 501, body: { error: 'llmRpc unavailable' } }
}

export function canUseOnDeviceLlm(): boolean {
  return false
}

export function isLocalLlmEngineTrulyReady(): boolean {
  return false
}

export function callLlmRpc(
  _method: string,
  _body: Record<string, unknown> = {},
): RpcEnvelope {
  return unavailable()
}

export async function callLlmRpcAsync(
  method: string,
  body: Record<string, unknown> = {},
): Promise<RpcEnvelope> {
  return callLlmRpc(method, body)
}

export function requireOnDeviceChatReply(text: string): string {
  const out = String(text || '').trim()
  if (!out) throw new OnDeviceLlmError(t('errors.soft.emptyModelReply'), 'empty_reply')
  return out
}

export type OnDeviceLlmRuntimeStatus = {
  installedModelIds: string[]
  loadedModelId: string
  loadedToolModelId?: string
  llmStuck: boolean
  llmBusy: boolean
}

export function parseOnDeviceLlmRuntimeStatus(
  body: Record<string, unknown>,
): OnDeviceLlmRuntimeStatus {
  const models = body.models
  const installedModelIds = Array.isArray(models)
    ? models.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : []
  return {
    installedModelIds,
    loadedModelId: typeof body.loadedModelId === 'string' ? body.loadedModelId.trim() : '',
    loadedToolModelId:
      typeof body.loadedToolModelId === 'string' ? body.loadedToolModelId.trim() : '',
    llmStuck: Boolean(body.llmStuck),
    llmBusy: Boolean(body.llmBusy),
  }
}

export function readOnDeviceLlmRuntimeStatus(): OnDeviceLlmRuntimeStatus | null {
  return null
}

export function listOnDeviceModelsFromNative(): string[] {
  return []
}

export async function loadOnDeviceLlmModel(_modelId: string): Promise<OnDeviceLlmRuntimeStatus> {
  missing()
}

export function unloadOnDeviceLlmModel(_modelId?: string): OnDeviceLlmRuntimeStatus {
  missing()
}

export function readOnDeviceRecommend(): {
  abi: string
  totalRamMb: number
  availMb: number
  recommendedIds: string[]
  available: boolean
} {
  return { abi: '', totalRamMb: 0, availMb: 0, recommendedIds: [], available: false }
}

export function startOnDeviceLlmDownload(_modelId: string): void {
  missing()
}

export function cancelOnDeviceLlmDownload(_modelId: string): void {
  missing()
}

export function readOnDeviceLlmEngineStatus(
  _packId: string = LLM_ENGINE_PACK_ID,
): null {
  return null
}

export function startOnDeviceLlmEngineDownload(_packId: string): void {
  missing()
}

export function cancelOnDeviceLlmEngineDownload(_packId: string): void {
  missing()
}

export function removeOnDeviceLlmEngine(_packId: string): void {
  missing()
}

export {
  LLM_ENGINE_PACK_ID,
  isLlmEnginePackId,
  isNativeLlmEnginePackId,
  isOnDeviceLlmNativeEnginePackId,
}

export function removeOnDeviceLlmModel(_modelId: string): void {
  missing()
}

export function startOnDeviceLlmImport(): void {
  missing()
}

export type OnDeviceChatContent = string | Array<Record<string, unknown>>

export function isOnDeviceChatTokenEvent(ev: LlmOnDeviceNativeEvent): boolean {
  if (!ev.text) return false
  return ev.event === 'token' || (ev.event === 'chat' && ev.phase === 'token')
}

export async function chatOnDeviceLlm(_input: {
  messages: Array<{ role: string; content: OnDeviceChatContent }>
  maxTokens?: number
  modelId?: string
  enableThinking?: boolean
  tools?: unknown[]
  onToken?: (text: string) => void
}): Promise<{ text: string; deviceName?: string }> {
  missing()
}

export function subscribeOnDeviceLlmNative(
  _listener: (event: LlmOnDeviceNativeEvent) => void,
): () => void {
  return () => {}
}
