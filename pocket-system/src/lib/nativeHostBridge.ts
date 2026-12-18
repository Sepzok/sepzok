import { isAndroidShell, isIosShell, isMacShell } from './a2hs.ts'
import { absentBridgeEnvelope, callPluginByRole, hostToken } from './pluginRoleCall.ts'
import { invokeActivityHostRpc } from './activityHostBridge.ts'
import { invokeBundledHostRpc } from './onDeviceHostBridge.ts'
import { invokeImeHostRpc } from './imeHostBridge.ts'
import { invokePermissionHostRpc } from './permissionHostBridge.ts'
import { androidHostPluginIds } from './androidHostPlugins.generated.ts'
import { invokeRemindHostRpc } from './remindHostBridge.ts'

export { absentBridgeEnvelope, callPluginByRole }

/** Native host RPC names shared by SepzokAndroid, SepzokIos, and SepzokMac. */
export type NativeHostRpcName =
  | 'remindRpc'
  | 'clipboardRpc'
  | 'deviceRpc'
  | 'permissionRpc'
  | 'speechRpc'
  | 'displayLanRpc'
  | 'hostHttpRpc'
  | 'appLogRpc'
  | 'networkAuditRpc'
  | 'taskKeepAliveRpc'
  | 'studioAgentRpc'
  | 'activityRpc'
  | 'motionRpc'
  | 'imeRpc'
  | 'speechInferRpc'
  | 'llmRpc'
  | 'imageRpc'
  | 'ocrRpc'
  | 'videoRpc'
  | 'detectRpc'
  | 'decisionRpc'
  | 'onDeviceMemoryRpc'
  | 'onDeviceStorageRpc'
  | 'assetKitRpc'
  | 'saveUserFileRpc'
  | 'projectFsRpc'

const ANDROID_PLUGIN_CALL: Partial<Record<NativeHostRpcName, true>> = {
  permissionRpc: true,
  remindRpc: true,
  imeRpc: true,
  activityRpc: true,
  ocrRpc: true,
  detectRpc: true,
  decisionRpc: true,
  assetKitRpc: true,
  speechInferRpc: true,
  llmRpc: true,
  imageRpc: true,
  videoRpc: true,
  deviceRpc: true,
  motionRpc: true,
  speechRpc: true,
  onDeviceMemoryRpc: true,
  onDeviceStorageRpc: true,
}

function androidHas(
  name: NativeHostRpcName,
): NonNullable<Window['SepzokAndroid']> | null {
  if (typeof window === 'undefined') return null
  const android = window.SepzokAndroid
  if (!android) return null
  const fn = ANDROID_PLUGIN_CALL[name]
    ? android.pluginCall
    : android[name as keyof typeof android]
  if (typeof fn !== 'function') return null
  if (isAndroidShell()) return android
  // Web e2e may inject SepzokAndroid.pluginCall under this flag.
  if (
    name === 'permissionRpc' &&
    (window as Window & { __sepzokE2eHostBridge?: boolean })
      .__sepzokE2eHostBridge === true
  ) {
    return android
  }
  return null
}

function iosHas(name: NativeHostRpcName): NonNullable<Window['SepzokIos']> | null {
  if (typeof window === 'undefined') return null
  if (!isIosShell()) return null
  const ios = window.SepzokIos
  if (!ios) return null
  const fn = ios[name as keyof typeof ios]
  return typeof fn === 'function' ? ios : null
}

function macHas(name: NativeHostRpcName): NonNullable<Window['SepzokMac']> | null {
  if (typeof window === 'undefined') return null
  if (!isMacShell()) return null
  const mac = window.SepzokMac
  if (!mac) return null
  const fn = mac[name as keyof typeof mac]
  return typeof fn === 'function' ? mac : null
}

/** True when the installed app exposes this RPC and the host token is present. */
export function hasNativeHostRpc(name: NativeHostRpcName): boolean {
  if (!hostToken()) return false
  return Boolean(androidHas(name) || iosHas(name) || macHas(name))
}

/** The one place that reads the host token; callers pass their own error so messages stay specific. */
export function requireHostBridgeToken(missing?: () => Error): string {
  const token = hostToken()
  if (!token) {
    throw missing ? missing() : new Error('missing host bridge token')
  }
  return token
}

/**
 * Call Android / iOS / Mac as `bridge.method(...)`. Do not extract the function.
 */
export function invokeNativeHostRpc(
  name: NativeHostRpcName,
  method: string,
  bodyJson: string,
): string | null {
  const token = hostToken()
  if (!token) return null
  const bundled = invokeBundledHostRpc(name, token, method, bodyJson)
  if (bundled !== undefined) return bundled
  const ime = invokeImeHostRpc(name, token, method, bodyJson)
  if (ime !== undefined) return ime
  const activity = invokeActivityHostRpc(name, token, method, bodyJson)
  if (activity !== undefined) return activity
  const remind = invokeRemindHostRpc(name, token, method, bodyJson)
  if (remind !== undefined) return remind
  const permission = invokePermissionHostRpc(name, token, method, bodyJson)
  if (permission !== undefined) return permission
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  const mac = window.SepzokMac
  switch (name) {
    case 'clipboardRpc':
      if (android && typeof android.clipboardRpc === 'function') {
        return android.clipboardRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.clipboardRpc === 'function') {
        return ios.clipboardRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.clipboardRpc === 'function') {
        return mac.clipboardRpc(token, method, bodyJson)
      }
      return null
    case 'deviceRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        return android.pluginCall(token, androidHostPluginIds.device, method, bodyJson)
      }
      if (ios && typeof ios.deviceRpc === 'function') {
        return ios.deviceRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.deviceRpc === 'function') {
        return mac.deviceRpc(token, method, bodyJson)
      }
      return null
    case 'speechRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        return android.pluginCall(token, androidHostPluginIds.speech, method, bodyJson)
      }
      if (ios && typeof ios.speechRpc === 'function') {
        return ios.speechRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.speechRpc === 'function') {
        return mac.speechRpc(token, method, bodyJson)
      }
      return null
    case 'displayLanRpc':
      if (android && typeof android.displayLanRpc === 'function') {
        return android.displayLanRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.displayLanRpc === 'function') {
        return ios.displayLanRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.displayLanRpc === 'function') {
        return mac.displayLanRpc(token, method, bodyJson)
      }
      return null
    case 'hostHttpRpc':
      if (android && typeof android.hostHttpRpc === 'function') {
        return android.hostHttpRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.hostHttpRpc === 'function') {
        return ios.hostHttpRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.hostHttpRpc === 'function') {
        return mac.hostHttpRpc(token, method, bodyJson)
      }
      return null
    case 'appLogRpc':
      if (android && typeof android.appLogRpc === 'function') {
        return android.appLogRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.appLogRpc === 'function') {
        return ios.appLogRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.appLogRpc === 'function') {
        return mac.appLogRpc(token, method, bodyJson)
      }
      return null
    case 'networkAuditRpc':
      if (android && typeof android.networkAuditRpc === 'function') {
        return android.networkAuditRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.networkAuditRpc === 'function') {
        return ios.networkAuditRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.networkAuditRpc === 'function') {
        return mac.networkAuditRpc(token, method, bodyJson)
      }
      return null
    case 'taskKeepAliveRpc':
      if (android && typeof android.taskKeepAliveRpc === 'function') {
        return android.taskKeepAliveRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.taskKeepAliveRpc === 'function') {
        return ios.taskKeepAliveRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.taskKeepAliveRpc === 'function') {
        return mac.taskKeepAliveRpc(token, method, bodyJson)
      }
      return null
    case 'studioAgentRpc':
      if (android && typeof android.studioAgentRpc === 'function') {
        return android.studioAgentRpc(token, method, bodyJson)
      }
      return null
    case 'projectFsRpc':
      if (android && typeof android.projectFsRpc === 'function') {
        return android.projectFsRpc(token, method, bodyJson)
      }
      return null
    case 'motionRpc':
      // Member call. Extracting pluginCall breaks the Android WebView bridge.
      if (android && typeof android.pluginCall === 'function') {
        return android.pluginCall(token, androidHostPluginIds.motion, method, bodyJson)
      }
      if (ios && typeof ios.motionRpc === 'function') {
        return ios.motionRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.motionRpc === 'function') {
        return mac.motionRpc(token, method, bodyJson)
      }
      return null
    case 'videoRpc':
      if (android && typeof android.pluginCall === 'function') {
        return callPluginByRole('video-edit', method, bodyJson)
      }
      if (ios && typeof ios.videoRpc === 'function') {
        return ios.videoRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.videoRpc === 'function') {
        return mac.videoRpc(token, method, bodyJson)
      }
      return null
    case 'saveUserFileRpc':
      if (android && typeof android.saveUserFileRpc === 'function') {
        return android.saveUserFileRpc(token, method, bodyJson)
      }
      if (ios && typeof ios.saveUserFileRpc === 'function') {
        return ios.saveUserFileRpc(token, method, bodyJson)
      }
      if (mac && typeof mac.saveUserFileRpc === 'function') {
        return mac.saveUserFileRpc(token, method, bodyJson)
      }
      return null
    default:
      return null
  }
}
