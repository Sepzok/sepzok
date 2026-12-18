/**
 * Member calls for native RPCs that belong to on-device engines or asset kits.
 * Shipping builds that include neither plugin resolve to the absent module.
 */
import { callPluginByRole } from './pluginRoleCall.ts'
import type { NativeHostRpcName } from './nativeHostBridge.ts'
import { ondeviceEngineByChannel } from './capability/ondeviceEngines.generated.ts'

export function invokeBundledHostRpc(
  name: NativeHostRpcName,
  token: string,
  method: string,
  bodyJson: string,
): string | null | undefined {
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  switch (name) {
    case 'speechInferRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        const row = ondeviceEngineByChannel('speechInferRpc')
        if (!row) return null
        return android.pluginCall(token, row.pluginId, method, bodyJson)
      }
      if (ios && typeof ios.speechInferRpc === 'function') {
        return ios.speechInferRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.speechInferRpc === 'function') {
        return mac.speechInferRpc(token, method, bodyJson)
      }
      return null
    case 'llmRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        const row = ondeviceEngineByChannel('llmRpc')
        if (!row) return null
        return android.pluginCall(token, row.pluginId, method, bodyJson)
      }
      if (ios && typeof ios.llmRpc === 'function') {
        return ios.llmRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.llmRpc === 'function') {
        return mac.llmRpc(token, method, bodyJson)
      }
      return null
    case 'imageRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        const row = ondeviceEngineByChannel('imageRpc')
        if (!row) return null
        return android.pluginCall(token, row.pluginId, method, bodyJson)
      }
      if (ios && typeof ios.imageRpc === 'function') {
        return ios.imageRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.imageRpc === 'function') {
        return mac.imageRpc(token, method, bodyJson)
      }
      return null
    case 'ocrRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        const row = ondeviceEngineByChannel('ocrRpc')
        if (!row) return null
        return android.pluginCall(token, row.pluginId, `${row.nativeMethodPrefix}${method}`, bodyJson)
      }
      if (ios && typeof ios.ocrRpc === 'function') {
        return ios.ocrRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.ocrRpc === 'function') {
        return mac.ocrRpc(token, method, bodyJson)
      }
      return null
    case 'detectRpc':
      if (android && typeof android.pluginCall === 'function') {
        const row = ondeviceEngineByChannel('detectRpc')
        if (!row) return null
        return android.pluginCall(token, row.pluginId, `${row.nativeMethodPrefix}${method}`, bodyJson)
      }
      if (ios && typeof ios.detectRpc === 'function') {
        return ios.detectRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.detectRpc === 'function') {
        return mac.detectRpc(token, method, bodyJson)
      }
      return null
    case 'decisionRpc':
      if (android && typeof android.pluginCall === 'function') {
        const row = ondeviceEngineByChannel('decisionRpc')
        if (!row) return null
        return android.pluginCall(token, row.pluginId, method, bodyJson)
      }
      if (ios && typeof ios.decisionRpc === 'function') {
        return ios.decisionRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.decisionRpc === 'function') {
        return mac.decisionRpc(token, method, bodyJson)
      }
      return null
    case 'onDeviceMemoryRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('on-device', `memory/${method}`, bodyJson)
      }
      if (ios && typeof ios.onDeviceMemoryRpc === 'function') {
        return ios.onDeviceMemoryRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.onDeviceMemoryRpc === 'function') {
        return mac.onDeviceMemoryRpc(token, method, bodyJson)
      }
      return null
    case 'onDeviceStorageRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('on-device', `storage/${method}`, bodyJson)
      }
      if (ios && typeof ios.onDeviceStorageRpc === 'function') {
        return ios.onDeviceStorageRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.onDeviceStorageRpc === 'function') {
        return mac.onDeviceStorageRpc(token, method, bodyJson)
      }
      return null
    case 'assetKitRpc':
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('asset-pack', method, bodyJson)
      }
      if (ios && typeof ios.assetKitRpc === 'function') {
        return ios.assetKitRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.assetKitRpc === 'function') {
        return mac.assetKitRpc(token, method, bodyJson)
      }
      return null
    default:
      return undefined
  }
}
