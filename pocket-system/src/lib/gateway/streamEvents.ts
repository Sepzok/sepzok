/**
 * Host-side subscription for Android gateway stream chunk events.
 * Native pushes CustomEvent('sepzap-capability-stream', { detail }).
 */

import { addHostCustomEventListener } from '../bridgeChannel.ts'

export type CapabilityStreamNativeEvent = {
  streamId: string
  event: 'delta' | 'done' | 'error'
  text?: string
  audioChunk?: string
  resultChunk?: string
  mimeType?: string
  speaker?: string
  error?: string
  status?: number
}

type NativeListener = (event: CapabilityStreamNativeEvent) => void

const nativeListeners = new Set<NativeListener>()
let nativeHookInstalled = false

function installNativeEventHook(): void {
  if (nativeHookInstalled || typeof window === 'undefined') return
  nativeHookInstalled = true
  addHostCustomEventListener('sepzap-capability-stream', ((ev: Event) => {
    const detail = (ev as CustomEvent<CapabilityStreamNativeEvent>).detail
    if (!detail || typeof detail !== 'object' || !detail.streamId || !detail.event) {
      return
    }
    for (const listener of nativeListeners) {
      try {
        listener(detail)
      } catch (err) {
        console.error('[sepzok.capability] stream listener failed', err)
      }
    }
  }) as EventListener)
}

export function subscribeCapabilityStreamEvents(
  listener: NativeListener,
): () => void {
  installNativeEventHook()
  nativeListeners.add(listener)
  return () => {
    nativeListeners.delete(listener)
  }
}
