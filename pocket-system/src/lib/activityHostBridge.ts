/** Member call for the step-count plugin. Builds that omit it resolve to the absent module. */
import { callPluginByRole } from './pluginRoleCall.ts'
import type { NativeHostRpcName } from './nativeHostBridge.ts'

export function invokeActivityHostRpc(
  name: NativeHostRpcName,
  token: string,
  method: string,
  bodyJson: string,
): string | null | undefined {
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  switch (name) {
    case 'activityRpc':
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('step-count', method, bodyJson)
      }
      if (ios && typeof ios.activityRpc === 'function') {
        return ios.activityRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.activityRpc === 'function') {
        return mac.activityRpc(token, method, bodyJson)
      }
      return null
    default:
      return undefined
  }
}
