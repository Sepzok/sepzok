import { isAndroidShell } from '../../../../src/lib/a2hs.ts'
import { onDeviceLocalToolsEnabled } from '../../../../src/lib/distribution/mode.ts'
import { hasNativeHostRpc } from '../../../../src/lib/nativeHostBridge.ts'

/**
 * Android owns JNI speechInferRpc (runtime-downloaded .so).
 * iOS stub must not block the WKWebView WASM host (engine in www, packs downloadable).
 */
export function prefersNativeSpeechInfer(): boolean {
  try {
    return isAndroidShell() && hasNativeHostRpc('speechInferRpc')
  } catch {
    return false
  }
}

/** Browser / iOS WASM speech: when Android native infer is not the authority. */
export function canUseBrowserSpeechInfer(): boolean {
  if (!onDeviceLocalToolsEnabled()) return false
  if (typeof WebAssembly === 'undefined') return false
  if (typeof Worker === 'undefined') return false
  if (typeof indexedDB === 'undefined') return false
  if (prefersNativeSpeechInfer()) return false
  return true
}
