/**
 * Capability slot policies — multi-backend selection on top of HostService.
 */
import { appendFacadeLog } from './facadeLog.ts'
import { HOST_SPACES } from './hostSpaces.ts'

export type SlotPolicy = 'exclusive' | 'facade' | 'multicast'

export type SlotRole = 'facade' | 'backend' | 'entry'

export type HostPluginSlot = {
  id: string
  policy: SlotPolicy
  role: SlotRole
}

export const HOST_SLOTS = {
  llmChat: 'llm.chat',
  chatReply: 'chat.reply',
  agentRuntime: 'agent.runtime',
  studioHarness: 'studio.harness',
  studioSurface: 'studio.surface',
  uiHome: 'ui.home',
  uiStudioChrome: 'ui.studioChrome',
  uiSkin: 'ui.skin',
  speechAsr: 'speech.asr',
  speechTts: 'speech.tts',
  cloudApi: 'cloud.api',
  imageGenerate: 'image.generate',
  visionOcr: 'vision.ocr',
  visionDetect: 'vision.detect',
  videoEdit: 'video.edit',
  decisionEngine: HOST_SPACES.decisionEngine,
} as const

export type SlotBackend = {
  pluginId: string
  slotId: string
  invoke: (method: string, params: unknown) => Promise<unknown>
  ready?: () => boolean
}

const backends = new Map<string, SlotBackend>()

export function registerSlotBackend(backend: SlotBackend): void {
  backends.set(backend.pluginId, backend)
  let ready = true
  try {
    ready = !backend.ready || backend.ready()
  } catch {
    ready = false
  }
  appendFacadeLog({
    scope: 'backend',
    slotId: backend.slotId,
    pluginId: backend.pluginId,
    message: `register ready=${ready}`,
  })
}

export function unregisterSlotBackend(pluginId: string): void {
  const removed = backends.get(pluginId)
  if (!removed) return
  backends.delete(pluginId)
  appendFacadeLog({
    scope: 'backend',
    level: 'w',
    slotId: removed.slotId,
    pluginId,
    message: 'unregister',
  })
}

export function listSlotBackends(slotId: string): SlotBackend[] {
  return [...backends.values()].filter((b) => b.slotId === slotId)
}

export function getSlotBackend(pluginId: string): SlotBackend | undefined {
  return backends.get(pluginId)
}

export function resetSlotBackendsForTests(): void {
  backends.clear()
}

/** Exclusive slots: at most one applied provider per slot id among candidates. */
export const EXCLUSIVE_SERVICE_IDS = new Set<string>([
  HOST_SLOTS.uiHome,
  HOST_SLOTS.uiStudioChrome,
  HOST_SLOTS.studioSurface,
  HOST_SLOTS.uiSkin,
])
