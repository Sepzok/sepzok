import {
  canUseOnDeviceMemoryBridge,
  emitMemoryStatusChanged,
  syncOnDeviceMemoryPolicy,
} from './memory.ts'
import {
  loadOnDeviceMemoryPrefs,
  ONDEVICE_MEMORY_CHANGE_EVENT,
} from './memoryPrefs.ts'
import { addHostCustomEventListener } from '../bridgeChannel.ts'
import {
  SPEECH_ONDEVICE_NATIVE_EVENT,
} from '../speech/speechBridge.generated.ts'
import { LLM_ONDEVICE_NATIVE_EVENT } from '../llm/ondevice/infer.ts'

let started = false

function pushPolicyToNative(): void {
  if (!canUseOnDeviceMemoryBridge()) return
  try {
    syncOnDeviceMemoryPolicy(loadOnDeviceMemoryPrefs())
  } catch {
    /* native bridge may not be ready yet */
  }
}

/** Sync memory policy to Android and listen for pref / visibility changes. */
export function startOnDeviceMemoryManager(): () => void {
  if (started || typeof window === 'undefined') return () => {}
  started = true

  pushPolicyToNative()

  const onPrefs = () => {
    pushPolicyToNative()
  }
  const onVisible = () => {
    if (document.visibilityState === 'hidden') {
      emitMemoryStatusChanged()
    }
  }

  window.addEventListener(ONDEVICE_MEMORY_CHANGE_EVENT, onPrefs)
  document.addEventListener('visibilitychange', onVisible)
  const onNativeStatus = (ev: Event) => {
    const detail = (ev as CustomEvent<{ event?: string }>).detail
    if (!detail || detail.event === 'progress' || detail.event === 'token') return
    emitMemoryStatusChanged()
  }
  const stopSpeech = addHostCustomEventListener(SPEECH_ONDEVICE_NATIVE_EVENT, onNativeStatus)
  const stopLlm = addHostCustomEventListener(LLM_ONDEVICE_NATIVE_EVENT, onNativeStatus)

  return () => {
    started = false
    window.removeEventListener(ONDEVICE_MEMORY_CHANGE_EVENT, onPrefs)
    document.removeEventListener('visibilitychange', onVisible)
    stopSpeech()
    stopLlm()
  }
}

/** First on-device capability / setup surface — start memory policy sync. */
export function ensureOnDeviceMemoryManager(): () => void {
  return startOnDeviceMemoryManager()
}

/** Test hook */
export function resetOnDeviceMemoryManagerForTests(): void {
  started = false
}
