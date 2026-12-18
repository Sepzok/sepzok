import { getCloudSessionToken } from '../../cloud/prefs.ts'
import {
  effectiveAiTransport,
} from '../../cloud/preferOfficialCloud.ts'
import { onDeviceLocalToolsEnabled } from '../../distribution/mode.ts'
import { syncHostLlmToGatewayIfReady } from '../../gateway/syncLlm.ts'
import { syncHostSpeechToGatewayIfReady } from '../../gateway/syncSpeech.ts'
import { bindSlmOnDevice } from '../../llm/languageSlots.ts'
import {
  markOnDeviceImagePackActive,
  markOnDeviceImagePackInstalled,
  markOnDeviceImagePackRemoved,
  loadOnDeviceImagePrefs,
} from '../../image/ondevice/prefs.ts'
import {
  markOnDeviceOcrPackActive,
  markOnDeviceOcrPackInstalled,
  markOnDeviceOcrPackRemoved,
  loadOnDeviceOcrPrefs,
} from '../../ocr/ondevice/prefs.ts'
import {
  markOnDeviceDetectPackInstalled,
  markOnDeviceDetectPackRemoved,
  loadOnDeviceDetectPrefs,
} from '../../detect/ondevice/prefs.ts'
import {
  contributedPackById,
  contributedPackRows,
  markContributedPackInstalled,
  markContributedPackRemoved,
} from '../../ondevice/contributedPacks.ts'
import { contributedPackInstalled } from '../contributedPackRuntime.ts'
import {
  markOnDeviceModelInstalled,
  markOnDeviceModelRemoved,
  markOnDeviceModelActive,
  loadOnDeviceLlmPrefs,
} from '../../llm/ondevice/prefs.ts'
import {
  removeOnDevicePack,
} from '../../ondevice/packDownload.ts'
import { queueOnDevicePackDownload } from '../../ondevice/setupQueue.ts'
import { loadSettings, saveSettings } from '../../settings.ts'
import {
  isOnDeviceAsrPluginId,
  isOnDeviceTtsPluginId,
} from '../../speech/ondevice/ids.ts'
import {
  loadSpeechOnDevicePrefs,
  markSpeechPackInstalled,
  markSpeechPackRemoved,
  saveSpeechOnDevicePrefs,
} from '../../speech/speechBridge.generated.ts'
import type { ApiSettings, NetworkAiTransport } from '../../../types.ts'
import { ENGINE_PACK_IDS, LLM_ONLINE_MODULE_ID } from './ids.ts'
import { OFFICIAL_CAPABILITY_MODULES } from './official.ts'
import { PLUGIN_CAPABILITY_MODULES } from './pluginModules.assembled.ts'
import type { CapabilityModule, CapabilityModuleSlot } from './types.ts'

const runtime = new Map<string, CapabilityModule>()
let officialRegistered = false
const catalogListeners = new Set<() => void>()

export function subscribeCapabilityModules(listener: () => void): () => void {
  catalogListeners.add(listener)
  return () => { catalogListeners.delete(listener) }
}

export function registerCapabilityModule(mod: CapabilityModule): void {
  if (ENGINE_PACK_IDS.includes(mod.id as (typeof ENGINE_PACK_IDS)[number])) {
    throw new Error(`engine packs are not capability modules: ${mod.id}`)
  }
  runtime.set(mod.id, mod)
  for (const listener of catalogListeners) listener()
}

export function unregisterCapabilityModule(id: string): void {
  const cur = runtime.get(id)
  if (cur?.source === 'official') return
  if (!runtime.delete(id)) return
  for (const listener of catalogListeners) listener()
}

export function registerOfficialCapabilityModules(): void {
  if (officialRegistered) return
  officialRegistered = true
  for (const mod of OFFICIAL_CAPABILITY_MODULES) {
    runtime.set(mod.id, mod)
  }
  for (const mod of PLUGIN_CAPABILITY_MODULES) {
    runtime.set(mod.id, mod)
  }
}

export function resetCapabilityModulesForTests(): void {
  runtime.clear()
  officialRegistered = false
}

export function listCapabilityModules(opts?: {
  includeHidden?: boolean
}): CapabilityModule[] {
  registerOfficialCapabilityModules()
  const rows: CapabilityModule[] = []
  for (const mod of runtime.values()) {
    if (!opts?.includeHidden && mod.visible && !mod.visible()) continue
    rows.push(mod)
  }
  return rows
}

export function getCapabilityModule(id: string): CapabilityModule | undefined {
  registerOfficialCapabilityModules()
  return runtime.get(id)
}

export function isCapabilityModuleInstalled(mod: CapabilityModule): boolean {
  if (mod.install === 'none') return true
  const packId = mod.packId || mod.id
  if (mod.slot === 'llm') {
    return loadOnDeviceLlmPrefs().installedModelIds.includes(packId)
  }
  if (mod.slot === 'image') {
    return loadOnDeviceImagePrefs().installedPackIds.includes(packId)
  }
  if (mod.slot === 'ocr') {
    return loadOnDeviceOcrPrefs().installedPackIds.includes(packId)
  }
  if (mod.slot === 'detect') {
    return loadOnDeviceDetectPrefs().installedPackIds.includes(packId)
  }
  if (contributedPackById(packId)) return contributedPackInstalled(packId)
  return loadSpeechOnDevicePrefs().installedPackIds.includes(packId)
}

export function isCapabilityModuleEnabled(mod: CapabilityModule): boolean {
  if (mod.slot === 'asr') {
    return loadSpeechOnDevicePrefs().speechAsrPluginId === mod.id
  }
  if (mod.slot === 'tts') {
    return loadSpeechOnDevicePrefs().speechTtsPluginId === mod.id
  }
  if (mod.slot === 'image') {
    return loadOnDeviceImagePrefs().activePackId === mod.id
  }
  if (mod.slot === 'ocr') {
    return loadOnDeviceOcrPrefs().activePackId === mod.id
  }
  if (mod.slot === 'detect') {
    return loadOnDeviceDetectPrefs().installedPackIds.includes(mod.id)
  }
  if (contributedPackById(mod.id)?.enableToggle === false) {
    return contributedPackInstalled(mod.id)
  }
  if (mod.slot === 'video') return true
  const settings = loadSettings()
  if (mod.id === LLM_ONLINE_MODULE_ID) {
    return effectiveAiTransport(settings) === 'pocket_proxy'
  }
  return (
    effectiveAiTransport(settings) === 'ondevice' &&
    loadOnDeviceLlmPrefs().activeModelId === mod.id
  )
}

export function enabledModuleId(slot: CapabilityModuleSlot): string {
  if (slot === 'asr') return loadSpeechOnDevicePrefs().speechAsrPluginId
  if (slot === 'tts') return loadSpeechOnDevicePrefs().speechTtsPluginId
  if (slot === 'image') return loadOnDeviceImagePrefs().activePackId
  if (slot === 'ocr') return loadOnDeviceOcrPrefs().activePackId
  if (slot === 'detect') return loadOnDeviceDetectPrefs().installedPackIds[0] || ''
  if (slot === 'decision') {
    return (
      contributedPackRows().find((row) => row.slot === slot && contributedPackInstalled(row.id))
        ?.id || ''
    )
  }
  if (slot === 'video') {
    return listCapabilityModules().find((mod) => mod.slot === 'video')?.id || ''
  }
  const settings = loadSettings()
  const transport = effectiveAiTransport(settings)
  if (transport === 'pocket_proxy') {
    return (
      listCapabilityModules({ includeHidden: true }).find(
        (mod) => mod.slot === 'llm' && mod.install === 'none',
      )?.id || ''
    )
  }
  if (transport === 'ondevice') {
    return loadOnDeviceLlmPrefs().activeModelId
  }
  return ''
}

export function installModule(id: string): void {
  const mod = getCapabilityModule(id)
  if (!mod) throw new Error(`unknown module: ${id}`)
  if (mod.install === 'none') {
    throw new Error(`cannot install ${id}`)
  }
  if (!onDeviceLocalToolsEnabled()) {
    throw new Error(`cannot install ${id}`)
  }
  const packId = mod.packId || mod.id
  queueOnDevicePackDownload(packId)
}

export function uninstallModule(id: string): void {
  const mod = getCapabilityModule(id)
  if (!mod) throw new Error(`unknown module: ${id}`)
  if (mod.install === 'none') {
    throw new Error(`cannot uninstall ${id}`)
  }
  if (isCapabilityModuleEnabled(mod)) {
    setModuleEnabled(id, false)
  }
  const packId = mod.packId || mod.id
  try {
    removeOnDevicePack(packId)
  } catch {
    /* files may already be gone */
  }
  if (mod.slot === 'llm') {
    markOnDeviceModelRemoved(packId)
  } else if (mod.slot === 'image') {
    markOnDeviceImagePackRemoved(packId)
  } else if (mod.slot === 'ocr') {
    markOnDeviceOcrPackRemoved(packId)
  } else if (mod.slot === 'detect') {
    markOnDeviceDetectPackRemoved(packId)
  } else if (contributedPackById(mod.id)) {
    markContributedPackRemoved(packId)
  } else {
    markSpeechPackRemoved(packId)
  }
}

export function noteModuleInstalled(id: string): void {
  const mod = getCapabilityModule(id)
  if (!mod || mod.install !== 'pack') return
  const packId = mod.packId || mod.id
  if (mod.slot === 'llm') {
    markOnDeviceModelInstalled(packId, { select: false })
    return
  }
  if (mod.slot === 'image') {
    markOnDeviceImagePackInstalled(packId, { select: false })
    return
  }
  if (mod.slot === 'ocr') {
    markOnDeviceOcrPackInstalled(packId, { select: false })
    return
  }
  if (mod.slot === 'detect') {
    markOnDeviceDetectPackInstalled(packId)
    return
  }
  if (contributedPackById(mod.id)) {
    markContributedPackInstalled(packId)
    return
  }
  markSpeechPackInstalled(packId, { select: false })
}

export function setModuleEnabled(id: string, enabled: boolean): void {
  const mod = getCapabilityModule(id)
  if (!mod) throw new Error(`unknown module: ${id}`)
  if (enabled && mod.install === 'pack' && !isCapabilityModuleInstalled(mod)) {
    throw new Error(`module not installed: ${id}`)
  }
  if (mod.slot === 'asr') {
    setSpeechEnabled('asr', enabled ? id : '')
    return
  }
  if (mod.slot === 'tts') {
    setSpeechEnabled('tts', enabled ? id : '')
    return
  }
  if (mod.slot === 'image') {
    markOnDeviceImagePackActive(enabled ? id : '')
    return
  }
  if (mod.slot === 'ocr') {
    markOnDeviceOcrPackActive(enabled ? id : '')
    return
  }
  if (mod.slot === 'detect') {
    return
  }
  if (contributedPackById(mod.id)?.enableToggle === false) {
    return
  }
  if (mod.slot === 'video') {
    return
  }
  setLlmEnabled(mod, enabled)
}

function setSpeechEnabled(kind: 'asr' | 'tts', pluginId: string): void {
  if (!pluginId) {
    saveSpeechOnDevicePrefs(
      kind === 'asr'
        ? { speechAsrPluginId: '', pinLocalAsr: false }
        : { speechTtsPluginId: '', pinLocalTts: false },
    )
    queueHostSpeechSync()
    return
  }
  if (kind === 'asr') {
    saveSpeechOnDevicePrefs({
      speechAsrPluginId: pluginId,
      pinLocalAsr: isOnDeviceAsrPluginId(pluginId),
    })
  } else {
    saveSpeechOnDevicePrefs({
      speechTtsPluginId: pluginId,
      pinLocalTts: isOnDeviceTtsPluginId(pluginId),
    })
  }
  queueHostSpeechSync()
}

function queueHostSpeechSync(): void {
  if (typeof window === 'undefined') return
  void syncHostSpeechToGatewayIfReady().catch(() => {})
}

function queueHostLlmSync(): void {
  if (typeof window === 'undefined') return
  void syncHostLlmToGatewayIfReady().catch(() => {})
}

function currentTransport(settings: ApiSettings): ApiSettings['aiTransport'] {
  return effectiveAiTransport(settings)
}

function asNetworkTransport(value: ApiSettings['aiTransport']): NetworkAiTransport | undefined {
  return value === 'byok' || value === 'pocket_proxy' ? value : undefined
}

function setLlmEnabled(mod: CapabilityModule, enabled: boolean): void {
  const settings = loadSettings()
  const transport = currentTransport(settings)
  if (!enabled) {
    if (mod.id === LLM_ONLINE_MODULE_ID) {
      // Stored official transport, not only the call-time effective value.
      // Effective can already be on-device when official is unavailable.
      if (settings.aiTransport !== 'pocket_proxy' && transport !== 'pocket_proxy') return
      saveSettings({ ...settings, aiTransport: 'off' })
      return
    }
    if (transport !== 'ondevice' || loadOnDeviceLlmPrefs().activeModelId !== mod.id) {
      return
    }
    const restore = settings.aiTransportBeforeOnDevice
    saveSettings({
      ...settings,
      aiTransport: restore === 'byok' || restore === 'pocket_proxy' ? restore : 'off',
    })
    return
  }

  if (mod.id === LLM_ONLINE_MODULE_ID) {
    saveSettings({
      ...settings,
      aiTransport: 'pocket_proxy',
    })
    queueHostLlmSync()
    return
  }

  const before =
    transport === 'byok' || transport === 'pocket_proxy'
      ? transport
      : asNetworkTransport(settings.aiTransportBeforeOnDevice)
  markOnDeviceModelActive(mod.id)
  const next = bindSlmOnDevice(loadSettings(), mod.id)
  saveSettings({
    ...next,
    aiTransport: 'ondevice',
    ...(before ? { aiTransportBeforeOnDevice: before } : {}),
  })
  queueHostLlmSync()
}

function moduleDeclaresNeedsSignIn(mod: CapabilityModule): boolean {
  if (mod.needsSignIn === undefined) return false
  if (typeof mod.needsSignIn === 'function') return mod.needsSignIn()
  return mod.needsSignIn
}

export function moduleNeedsSignIn(mod: CapabilityModule): boolean {
  if (mod.install !== 'none') return false
  if (!moduleDeclaresNeedsSignIn(mod)) return false
  return !getCloudSessionToken()
}
