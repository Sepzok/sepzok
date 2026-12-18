/**
 * Android on-device LLM via SepzokAndroid.pluginCall(the declared LLM engine plugin).
 * Call on the injected object — do not extract.
 */
import { onDeviceLocalToolsEnabled } from '../../distribution/mode.ts'
// Leaf module. The hostCapabilityMesh barrel is still initializing when this file loads.
import { registerLocalHostSlotProbe } from '../../meshBridge.ts'
import { callHostCapability } from '../../meshBridge.ts'
import { desktopLlmRpc, isDesktopOnDeviceReady } from '../../ondevice/desktopHost.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../../bridgeChannel.ts'
import { t } from '../../i18n/runtime.ts'
import { parseOnDeviceBridgeError } from '../../ondevice/testError.ts'
import { logOnDeviceLlmRpc } from '../../ondevice/runtimeLog.ts'
import { applyOnDeviceNoThink, stripOnDeviceThink } from './chatPrompt.ts'
import {
  downloadUrlsForOnDeviceModel,
  getOnDeviceModel,
  isToolOnlyOnDeviceModel,
} from './catalog.ts'
import {
  LLM_ENGINE_PACK_ID,
  type LlmEngineStatus,
  isLlmEnginePackId,
} from './engine.ts'
import {
  isNativeLlmEnginePackId,
  isOnDeviceLlmNativeEnginePackId,
} from './nativeEngines.ts'

export const LLM_ONDEVICE_NATIVE_EVENT = 'sepzok-llm-ondevice-native'

export type LlmOnDeviceNativeEvent = {
  event:
    | 'progress'
    | 'done'
    | 'error'
    | 'token'
    | 'status'
    | 'chat'
    | 'load'
    | 'slotInstalled'
    | 'slotError'
  slot?: {
    id?: string
    name?: string
    type?: string
    arch?: string
    bytes?: number
    mmproj?: boolean
    prompt?: string
  }
  phase?: 'done' | 'error' | 'token'
  requestId?: string
  packId?: string
  modelId?: string
  received?: number
  total?: number
  text?: string
  error?: string
  code?: string
  detail?: string
  loadedModelId?: string
  llmStuck?: boolean
  llmBusy?: boolean
}

type RpcEnvelope = {
  ok: boolean
  status: number
  deviceName?: string
  body: Record<string, unknown> & {
    error?: string
    code?: string
    detail?: string
    text?: string
    models?: unknown
    available?: boolean
    started?: boolean
    requestId?: string
    abi?: string
    totalRamMb?: number
    availMb?: number
    recommendedIds?: unknown
    bindCurrent?: boolean
    loadedModelId?: string
    llmStuck?: boolean
    llmBusy?: boolean
    engineLinked?: boolean
  }
}

export function canUseOnDeviceLlm(): boolean {
  return onDeviceLocalToolsEnabled() && (hasNativeHostRpc('llmRpc') || isDesktopOnDeviceReady())
}

function callLocalLlmRpc(
  method: string,
  body: Record<string, unknown>,
): RpcEnvelope | null {
  if (hasNativeHostRpc('llmRpc')) {
    const raw = invokeNativeHostRpc('llmRpc', method, JSON.stringify(body))
    if (raw == null) {
      return { ok: false, status: 501, body: { error: 'llmRpc unavailable' } }
    }
    try {
      const parsed = JSON.parse(raw) as RpcEnvelope
      if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
        return { ok: false, status: 500, body: { error: 'invalid envelope' } }
      }
      if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
      return parsed
    } catch {
      return { ok: false, status: 500, body: { error: 'bridge call failed' } }
    }
  }
  if (isDesktopOnDeviceReady()) {
    return desktopLlmRpc(method, body)
  }
  return null
}

/** True when local llmRpc can actually run (not stub / not_linked). */
export function isLocalLlmEngineTrulyReady(): boolean {
  const env = callLocalLlmRpc('status', {})
  if (!env || !env.ok) return false
  if (env.body.engineLinked === false) return false
  if (env.body.code === 'engine_not_linked') return false
  return true
}

/** Product chat may mesh (async only); load/download/unload/status stay on this device. */
const LLM_PRODUCT_METHODS = new Set(['chat', 'chatAsync'])

/** This device only. Product chat that may use a mine peer goes through callLlmRpcAsync. */
export function callLlmRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const startedAt = Date.now()
  const local = callLocalLlmRpc(method, body)
  const env =
    local ??
    ({ ok: false, status: 501, body: { error: 'llmRpc unavailable' } } as RpcEnvelope)
  logOnDeviceLlmRpc(method, body, env, startedAt)
  return env
}

/** Prefer for chat: awaits device-name picker when multiple mine peers. */
export async function callLlmRpcAsync(
  method: string,
  body: Record<string, unknown> = {},
): Promise<RpcEnvelope> {
  const startedAt = Date.now()
  if (!LLM_PRODUCT_METHODS.has(method)) {
    const local = callLocalLlmRpc(method, body)
    const env =
      local ??
      ({ ok: false, status: 501, body: { error: 'llmRpc unavailable' } } as RpcEnvelope)
    logOnDeviceLlmRpc(method, body, env, startedAt)
    return env
  }
  const env = await callHostCapability({
    id: 'chat.reply',
    method,
    body,
    localExec: async () => {
      const local = callLocalLlmRpc(method, body)
      if (!local) {
        return { ok: false, status: 501, body: { error: 'llmRpc unavailable' } }
      }
      return { ok: local.ok, status: local.status, body: local.body }
    },
  })
  logOnDeviceLlmRpc(method, body, env, startedAt)
  return env
}

registerLocalHostSlotProbe('chat.reply', isLocalLlmEngineTrulyReady)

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

/** Empty / think-only replies are not a successful completion. */
export function requireOnDeviceChatReply(text: string): string {
  const out = String(text || '').trim()
  if (!out) {
    throw new OnDeviceLlmError(t('errors.soft.emptyModelReply'), 'empty_reply')
  }
  return out
}

function throwFrom(env: RpcEnvelope): never {
  const parsed = parseOnDeviceBridgeError(
    env.body,
    t('settings.ondevice.downloadFailed'),
    'ondevice_llm',
  )
  throw new OnDeviceLlmError(parsed.message, parsed.code, parsed.detail)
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
    loadedModelId:
      typeof body.loadedModelId === 'string' ? body.loadedModelId.trim() : '',
    loadedToolModelId:
      typeof body.loadedToolModelId === 'string' ? body.loadedToolModelId.trim() : '',
    llmStuck: Boolean(body.llmStuck),
    llmBusy: Boolean(body.llmBusy),
  }
}

export function readOnDeviceLlmRuntimeStatus(): OnDeviceLlmRuntimeStatus | null {
  if (!canUseOnDeviceLlm()) return null
  const env = callLlmRpc('available')
  if (!env.ok) return null
  return parseOnDeviceLlmRuntimeStatus(env.body)
}

export function listOnDeviceModelsFromNative(): string[] {
  return readOnDeviceLlmRuntimeStatus()?.installedModelIds ?? []
}

export async function loadOnDeviceLlmModel(
  modelId: string,
): Promise<OnDeviceLlmRuntimeStatus> {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const started = callLlmRpc('loadAsync', { modelId })
  if (started.ok && started.body.started === true) {
    const requestId =
      typeof started.body.requestId === 'string' ? started.body.requestId : ''
    await waitForOnDeviceLoad(requestId)
    return (
      readOnDeviceLlmRuntimeStatus() ?? {
        installedModelIds: [],
        loadedModelId: modelId,
        llmStuck: false,
        llmBusy: false,
      }
    )
  }
  const env = callLlmRpc('load', { modelId })
  if (!env.ok) throwFrom(env)
  return (
    readOnDeviceLlmRuntimeStatus() ?? {
      installedModelIds: [],
      loadedModelId:
        typeof env.body.modelId === 'string' ? env.body.modelId : modelId,
      llmStuck: false,
      llmBusy: false,
    }
  )
}

function waitForOnDeviceLoad(requestId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeOnDeviceLlmNative((ev) => {
      if (ev.event !== 'load') return
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.phase === 'done') {
        unsub()
        resolve()
        return
      }
      if (ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(
          ev,
          t('settings.ondevice.downloadFailed'),
          'ondevice_llm',
        )
        reject(new OnDeviceLlmError(parsed.message, parsed.code, parsed.detail))
      }
    })
  })
}

export function unloadOnDeviceLlmModel(modelId?: string): OnDeviceLlmRuntimeStatus {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('unload', modelId ? { modelId } : {})
  if (!env.ok) throwFrom(env)
  return (
    readOnDeviceLlmRuntimeStatus() ?? {
      installedModelIds: [],
      loadedModelId: '',
      llmStuck: false,
      llmBusy: false,
    }
  )
}

export function readOnDeviceRecommend(): {
  abi: string
  totalRamMb: number
  availMb: number
  recommendedIds: string[]
  available: boolean
} {
  if (!canUseOnDeviceLlm()) {
    return {
      abi: '',
      totalRamMb: 0,
      availMb: 0,
      recommendedIds: [],
      available: false,
    }
  }
  const env = callLlmRpc('recommend')
  const ids = Array.isArray(env.body.recommendedIds)
    ? env.body.recommendedIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0,
      )
    : []
  return {
    abi: typeof env.body.abi === 'string' ? env.body.abi : '',
    totalRamMb: Number(env.body.totalRamMb) || 0,
    availMb: Number(env.body.availMb) || 0,
    recommendedIds: ids,
    available: env.ok && env.body.available !== false,
  }
}

export function startOnDeviceLlmDownload(modelId: string): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  if (!getOnDeviceModel(modelId)) {
    throw new OnDeviceLlmError(t('settings.ondevice.downloadFailed'), 'unknown_model')
  }
  const env = callLlmRpc('downloadAndReady', {
    modelId,
    urls: downloadUrlsForOnDeviceModel(modelId),
  })
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceLlmDownload(modelId: string): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('cancelDownload', { modelId })
  if (!env.ok) throwFrom(env)
}

function parseEngineStatus(
  body: Record<string, unknown>,
): LlmEngineStatus {
  return {
    linked: Boolean(body.linked),
    installed: Boolean(body.installed),
    version: typeof body.version === 'string' ? body.version : '',
    abi: typeof body.abi === 'string' ? body.abi : '',
    available: Boolean(body.available),
    bytes: typeof body.bytes === 'number' ? body.bytes : 0,
  }
}

export function readOnDeviceLlmEngineStatus(
  packId: string = LLM_ENGINE_PACK_ID,
): LlmEngineStatus | null {
  if (!canUseOnDeviceLlm()) return null
  const env = callLlmRpc('engine', { packId })
  if (!env.ok) return null
  return parseEngineStatus(env.body)
}

export function startOnDeviceLlmEngineDownload(packId: string): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('downloadEngine', { packId })
  if (!env.ok) throwFrom(env)
}

export function cancelOnDeviceLlmEngineDownload(packId: string): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('cancelEngineDownload', { packId })
  if (!env.ok) throwFrom(env)
}

export function removeOnDeviceLlmEngine(packId: string): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('removeEngine', { packId })
  if (!env.ok) throwFrom(env)
}

export {
  LLM_ENGINE_PACK_ID,
  isLlmEnginePackId,
  isNativeLlmEnginePackId,
  isOnDeviceLlmNativeEnginePackId,
}

export function removeOnDeviceLlmModel(modelId: string): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('remove', { modelId })
  if (!env.ok) throwFrom(env)
}

export function startOnDeviceLlmImport(): void {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const env = callLlmRpc('import', {})
  if (!env.ok) throwFrom(env)
}

export type OnDeviceChatContent =
  | string
  | Array<Record<string, unknown>>

export function isOnDeviceChatTokenEvent(ev: LlmOnDeviceNativeEvent): boolean {
  if (!ev.text) return false
  return ev.event === 'token' || (ev.event === 'chat' && ev.phase === 'token')
}

function waitForOnDeviceChat(
  requestId: string,
  onToken?: (text: string) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeOnDeviceLlmNative((ev) => {
      if (isOnDeviceChatTokenEvent(ev) && (!ev.requestId || ev.requestId === requestId)) {
        onToken?.(ev.text as string)
        return
      }
      if (ev.event !== 'chat') return
      if (ev.requestId && ev.requestId !== requestId) return
      if (ev.phase === 'done') {
        unsub()
        resolve(typeof ev.text === 'string' ? ev.text : '')
        return
      }
      if (ev.phase === 'error') {
        unsub()
        const parsed = parseOnDeviceBridgeError(
          ev,
          t('settings.ondevice.downloadFailed'),
          'ondevice_llm',
        )
        reject(new OnDeviceLlmError(parsed.message, parsed.code, parsed.detail))
      }
    })
  })
}

export async function chatOnDeviceLlm(input: {
  messages: Array<{ role: string; content: OnDeviceChatContent }>
  maxTokens?: number
  modelId?: string
  enableThinking?: boolean
  tools?: unknown[]
  onToken?: (text: string) => void
}): Promise<{ text: string; deviceName?: string }> {
  if (!canUseOnDeviceLlm()) {
    throw new OnDeviceLlmError(t('settings.ondevice.androidOnly'), 'not_android')
  }
  const messages =
    input.tools?.length || isToolOnlyOnDeviceModel(input.modelId || '')
      ? input.messages
      : applyOnDeviceNoThink(
          input.messages,
          input.enableThinking === true,
          input.modelId || '',
        )
  const payload = {
    messages,
    maxTokens: input.maxTokens ?? 128,
    modelId: input.modelId || '',
    enableThinking: input.enableThinking === true,
    ...(input.tools?.length ? { tools: input.tools } : {}),
  }
  const started = await callLlmRpcAsync('chatAsync', payload)
  const deviceName =
    typeof started.deviceName === 'string' ? started.deviceName : undefined
  if (started.ok && started.body.started === true) {
    const requestId =
      typeof started.body.requestId === 'string' ? started.body.requestId : ''
    let gotToken = false
    const text = stripOnDeviceThink(
      await waitForOnDeviceChat(requestId, (chunk) => {
        gotToken = true
        input.onToken?.(chunk)
      }),
    )
    if (text && !gotToken) input.onToken?.(text)
    return { text: requireOnDeviceChatReply(text), deviceName }
  }
  const env = await callLlmRpcAsync('chat', payload)
  if (!env.ok) throwFrom(env)
  const text = stripOnDeviceThink(
    typeof env.body.text === 'string' ? env.body.text : '',
  )
  if (text) input.onToken?.(text)
  const envDevice =
    typeof env.deviceName === 'string' ? env.deviceName : deviceName
  return { text: requireOnDeviceChatReply(text), deviceName: envDevice }
}

export function subscribeOnDeviceLlmNative(
  listener: (event: LlmOnDeviceNativeEvent) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const onEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<LlmOnDeviceNativeEvent>).detail
    if (!detail || typeof detail !== 'object' || !('event' in detail)) return
    listener(detail)
  }
  return addHostCustomEventListener(LLM_ONDEVICE_NATIVE_EVENT, onEvent)
}
