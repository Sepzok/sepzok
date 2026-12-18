/** Member call for the input-method plugin. Builds that omit it resolve to the absent module. */
import { callPluginByRole } from './pluginRoleCall.ts'
import type { NativeHostRpcName } from './nativeHostBridge.ts'

export function invokeImeHostRpc(
  name: NativeHostRpcName,
  token: string,
  method: string,
  bodyJson: string,
): string | null | undefined {
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  switch (name) {
    case 'imeRpc':
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('input-method', method, bodyJson)
      }
      if (ios && typeof ios.imeRpc === 'function') {
        return ios.imeRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.imeRpc === 'function') {
        return mac.imeRpc(token, method, bodyJson)
      }
      return null
    default:
      return undefined
  }
}
