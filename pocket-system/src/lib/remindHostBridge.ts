/** Member call for the exact-alarm plugin. Builds that omit it resolve to the absent module. */
import { callPluginByRole } from './pluginRoleCall.ts'
import type { NativeHostRpcName } from './nativeHostBridge.ts'

export function invokeRemindHostRpc(
  name: NativeHostRpcName,
  token: string,
  method: string,
  bodyJson: string,
): string | null | undefined {
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  switch (name) {
    case 'remindRpc':
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('exact-alarm', method, bodyJson)
      }
      if (ios && typeof ios.remindRpc === 'function') {
        return ios.remindRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.remindRpc === 'function') {
        return mac.remindRpc(token, method, bodyJson)
      }
      return null
    default:
      return undefined
  }
}
