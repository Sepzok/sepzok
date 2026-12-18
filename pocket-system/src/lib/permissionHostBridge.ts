/** Member call for the OS permission plugin. Builds that omit it resolve to the absent module. */
import { callPluginByRole } from './pluginRoleCall.ts'
import type { NativeHostRpcName } from './nativeHostBridge.ts'

export function invokePermissionHostRpc(
  name: NativeHostRpcName,
  token: string,
  method: string,
  bodyJson: string,
): string | null | undefined {
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  switch (name) {
    case 'permissionRpc':
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('permissions', method, bodyJson)
      }
      if (ios && typeof ios.permissionRpc === 'function') {
        return ios.permissionRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.permissionRpc === 'function') {
        return mac.permissionRpc(token, method, bodyJson)
      }
      return null
    default:
      return undefined
  }
}
