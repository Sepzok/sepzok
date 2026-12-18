import { isBridgeSource } from '../bridgeChannel.ts'
import type { RuntimeErrorPayload } from '../../types'

export type HostBridgeMethod =
  | 'listApps'
  | 'openApp'
  | 'installPreset'
  | 'openSettings'
  | 'openStudio'
  | 'openLibrary'
  | 'requestAddToHomeScreen'
  | 'requestPinShortcut'
  | 'getLastAppId'

export interface HostBridgeRequest {
  source: 'sepzok-host'
  type: 'request'
  id: number
  method: HostBridgeMethod
  params?: Record<string, unknown>
}

export function isHostBridgeRequest(data: unknown): data is HostBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as HostBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzok-host') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export function isRuntimeMessage(
  data: unknown,
): data is { source: 'sepzok-runtime'; payload: RuntimeErrorPayload } {
  if (!data || typeof data !== 'object') return false
  const d = data as { source?: string; payload?: RuntimeErrorPayload }
  return d.source === 'sepzok-runtime' && Boolean(d.payload?.message)
}

export type AppTestMessageType = 'done' | 'screenshot'

export interface AppTestDonePayload {
  ok: boolean
  results: Array<{ ok: boolean; name: string; detail: string }>
  screenshots: Array<{ label: string; dataUrl: string }>
  invokes: Array<{
    method: string
    connectionId: string
    name: string
    at: number
  }>
  message?: string
}

export interface AppTestMessage {
  source: 'sepzap-test'
  type: AppTestMessageType
  payload: AppTestDonePayload | { label: string; dataUrl: string }
}

export function isAppTestMessage(data: unknown): data is AppTestMessage {
  if (!data || typeof data !== 'object') return false
  const d = data as AppTestMessage
  return (
    isBridgeSource(d.source, 'suyzoy-test') &&
    (d.type === 'done' || d.type === 'screenshot') &&
    Boolean(d.payload)
  )
}

export type InteractPreviewAction =
  | 'snapshot'
  | 'click'
  | 'fill'
  | 'screenshot'
  | 'wait'

export interface InteractResponseMessage {
  source: 'sepzap-interact'
  type: 'response'
  id: number
  ok: boolean
  result?: {
    snapshot?: string
    dataUrl?: string
    logs?: string[]
    needHostShot?: boolean
  } | null
  error?: string
}

export function isInteractReadyMessage(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const d = data as { source?: string; type?: string }
  return d.source === 'sepzap-interact' && d.type === 'ready'
}

export function isInteractResponseMessage(
  data: unknown,
): data is InteractResponseMessage {
  if (!data || typeof data !== 'object') return false
  const d = data as InteractResponseMessage
  return (
    d.source === 'sepzap-interact' &&
    d.type === 'response' &&
    typeof d.id === 'number'
  )
}

export interface StorageMutationMessage {
  source: 'sepzap-storage'
  type: 'mutate'
  method: 'setItem' | 'removeItem' | 'clear'
  key?: string
  value?: string
}

export function isStorageMutation(data: unknown): data is StorageMutationMessage {
  if (!data || typeof data !== 'object') return false
  const d = data as StorageMutationMessage
  return (
    d.source === 'sepzap-storage' &&
    d.type === 'mutate' &&
    (d.method === 'setItem' || d.method === 'removeItem' || d.method === 'clear')
  )
}

export type CapabilityBridgeMethod =
  | 'listCapabilities'
  | 'invoke'
  | 'invokeStream'
  | 'cancelStream'

export interface CapabilityBridgeRequest {
  source: 'sepzap-capability'
  type: 'request'
  id: number
  method: CapabilityBridgeMethod
  params?: Record<string, unknown>
}

export function isCapabilityBridgeRequest(
  data: unknown,
): data is CapabilityBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as CapabilityBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-capability') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}
