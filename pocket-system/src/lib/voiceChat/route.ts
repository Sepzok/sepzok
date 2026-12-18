/**
 * 语音对话走哪条回复路径：已固定本机模型就用本机，联网对话仅在使用官方模型时检查积分，
 * 官方不可用（含额度用尽）且本机模型就绪时用本机。
 */
import {
  chatNetworkSettings,
  isChatNetworkReady,
} from '../capability/hostAiPath.ts'
import { canUseOnDeviceLlm } from '../llm/ondevice/infer.ts'
import {
  loadOnDeviceLlmPrefs,
  type OnDeviceLlmPrefs,
} from '../llm/ondevice/prefs.ts'
import { loadSettings } from '../settings.ts'
import type { ApiSettings } from '../../types.ts'
import { effectiveAiTransport } from '../cloud/preferOfficialCloud.ts'
import { readPointsGate } from '../cloud/pointsGate.ts'
import {
  type VoiceChatRoute,
  resolveVoiceChatRoute,
} from './routeMatrix.ts'

export type { VoiceChatRoute } from './routeMatrix.ts'
export { resolveVoiceChatRoute } from './routeMatrix.ts'
export { chatNetworkSettings }

export function hasInstalledSlm(
  prefs: OnDeviceLlmPrefs = loadOnDeviceLlmPrefs(),
): boolean {
  const id = prefs.activeModelId.trim()
  return Boolean(id && prefs.installedModelIds.includes(id))
}

export function isOnDeviceChatReady(): boolean {
  if (!hasInstalledSlm()) return false
  return canUseOnDeviceLlm()
}

export function isOfficialChatReady(
  settings: ApiSettings = loadSettings(),
): boolean {
  return isChatNetworkReady(settings)
}

export function chatUsesOfficialPoints(settings: ApiSettings): boolean {
  // An explicit official selection still requires login if availability changes mid-turn.
  return settings.aiTransport === 'pocket_proxy' || effectiveAiTransport(settings) === 'pocket_proxy'
}

function networkChatAvailable(): boolean {
  const settings = loadSettings()
  if (!isChatNetworkReady(settings)) return false
  return !chatUsesOfficialPoints(chatNetworkSettings(settings)) ||
    readPointsGate('chat').state !== 'exhausted'
}

export function isLocalChatPinned(
  prefs: OnDeviceLlmPrefs = loadOnDeviceLlmPrefs(),
): boolean {
  return prefs.lightAppUsesOnDevice === true
}

/** 宿主统一入口：调用方不要自己拼这三个条件。 */
export function resolveHostVoiceChatRoute(
  deps: {
    ready?: boolean
    officialReady?: boolean
    prefs?: OnDeviceLlmPrefs
    pinLocal?: boolean
  } = {},
): VoiceChatRoute {
  const prefs = deps.prefs ?? loadOnDeviceLlmPrefs()
  const officialReady =
    deps.officialReady ?? networkChatAvailable()
  return resolveVoiceChatRoute({
    ondeviceReady: deps.ready ?? isOnDeviceChatReady(),
    officialReady,
    pinLocal: deps.pinLocal ?? isLocalChatPinned(prefs),
  })
}
