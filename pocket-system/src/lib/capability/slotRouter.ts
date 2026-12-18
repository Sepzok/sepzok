/**
 * invokeHostSlot — wired / delivered / picker routing (ports router semantics).
 *
 * Auto-start: when no ready backend exists (or the wired provider is not
 * ready), re-run the host reconcile once on demand and retry before failing —
 * covers boot races and state changes that slipped past event-driven
 * reconciles, so "能力没准备好" self-heals instead of erroring out.
 */
import { loadSettings } from '../settings.ts'
import type { ApiSettings } from '../../types.ts'
import { effectiveAiTransport, prefersOfficialCloud } from '../cloud/preferOfficialCloud.ts'
import { getActiveCloudBackendId, getServiceProfile } from '../cloud/serviceProfile.ts'
import {
  appendFacadeLog,
  recordFacadeRoutingFailure,
} from './facadeLog.ts'
import { resolveWiredSpeechAsrId, resolveWiredSpeechTtsId } from './hostAiPath.ts'
import { wiredLlmChatPluginId } from './llmTransportBackends.generated.ts'
import { ondeviceSlotBackendIdForSlot } from './ondeviceEngines.generated.ts'
import { HOST_SLOTS, listSlotBackends, type SlotBackend } from './slots.ts'

export type SlotCandidate = {
  pluginId: string
  label: string
}

export type SlotInvokeResult<T> =
  | { kind: 'wired'; providerId: string; value: T }
  | { kind: 'delivered'; providerId: string; value: T }

let pickerHandler:
  | ((candidates: SlotCandidate[]) => Promise<string | null>)
  | null = null

export function setSlotPickerHandler(
  fn: ((candidates: SlotCandidate[]) => Promise<string | null>) | null,
): void {
  pickerHandler = fn
}

function readyBackends(slotId: string): SlotBackend[] {
  return listSlotBackends(slotId).filter((b) => !b.ready || b.ready())
}

function wiredProviderId(slotId: string, settings: ApiSettings): string | null {
  if (slotId === 'llm.chat') {
    return resolveWiredLlmBackendId(settings)
  }
  if (slotId === HOST_SLOTS.chatReply) return ondeviceSlotBackendIdForSlot(slotId)
  if (slotId === 'speech.asr') return resolveWiredSpeechAsrBackendId()
  if (slotId === 'speech.tts') return resolveWiredSpeechTtsBackendId()
  if (slotId === 'cloud.api') return resolveWiredCloudBackendId()
  if (slotId === HOST_SLOTS.imageGenerate) return ondeviceSlotBackendIdForSlot(slotId)
  if (slotId === HOST_SLOTS.visionOcr) return ondeviceSlotBackendIdForSlot(slotId)
  if (slotId === HOST_SLOTS.visionDetect) return ondeviceSlotBackendIdForSlot(slotId)
  if (slotId === HOST_SLOTS.decisionEngine) return ondeviceSlotBackendIdForSlot(slotId)
  return null
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? '')
}

/** Re-run reconcile once; newly-desired backends apply synchronously. */
async function autoStartSlot(
  slotId: string,
  method: string,
  wiredId: string | undefined,
  reason: 'no_ready_backend' | 'wired_not_ready',
): Promise<void> {
  appendFacadeLog({
    scope: 'autostart',
    level: 'w',
    slotId,
    message: `${method} ${reason} → reconcile + retry`,
    detail: `wired=${wiredId ?? '-'} registered=${listSlotBackends(slotId)
      .map((b) => b.pluginId)
      .join(',') || '-'}`,
  })
  try {
    const { reconcileHostPluginsFromCache } = await import('./kernel.ts')
    reconcileHostPluginsFromCache()
  } catch (err) {
    appendFacadeLog({
      scope: 'autostart',
      level: 'e',
      slotId,
      message: `reconcile failed: ${errorMessage(err)}`,
    })
  }
}

async function invokeWithLog<T>(
  slotId: string,
  method: string,
  backend: SlotBackend,
  params: unknown,
  startedAt: number,
): Promise<T> {
  try {
    const value = await backend.invoke(method, params)
    appendFacadeLog({
      scope: 'invoke',
      slotId,
      pluginId: backend.pluginId,
      message: `${method} ok ${Date.now() - startedAt}ms`,
    })
    return value as T
  } catch (err) {
    appendFacadeLog({
      scope: 'invoke',
      level: 'e',
      slotId,
      pluginId: backend.pluginId,
      message: `${method} fail ${Date.now() - startedAt}ms`,
      detail: errorMessage(err),
    })
    throw err
  }
}

export async function invokeHostSlot<T>(
  slotId: string,
  method: string,
  params: unknown,
  opts?: { preferredProviderId?: string },
): Promise<T> {
  const settings = loadSettings()
  if (slotId === 'llm.chat' && effectiveAiTransport(settings) === 'off') {
    throw new Error(`host slot ${slotId}: chat module is off`)
  }
  const startedAt = Date.now()
  const wiredId =
    opts?.preferredProviderId ?? wiredProviderId(slotId, settings) ?? undefined

  let candidates = readyBackends(slotId)
  if (!candidates.length) {
    await autoStartSlot(slotId, method, wiredId, 'no_ready_backend')
    candidates = readyBackends(slotId)
  } else if (wiredId && !candidates.some((c) => c.pluginId === wiredId)) {
    await autoStartSlot(slotId, method, wiredId, 'wired_not_ready')
    candidates = readyBackends(slotId)
  }

  if (!candidates.length) {
    appendFacadeLog({
      scope: 'routing',
      level: 'e',
      slotId,
      message: `${method} host slot unavailable`,
      detail: `wired=${wiredId ?? '-'} ms=${Date.now() - startedAt}`,
    })
    void recordFacadeRoutingFailure({
      slotId,
      method,
      reason: 'unavailable',
      wiredId,
    })
    throw new Error(`host slot unavailable: ${slotId}`)
  }

  if (wiredId) {
    const hit = candidates.find((c) => c.pluginId === wiredId)
    if (hit) {
      return invokeWithLog<T>(slotId, method, hit, params, startedAt)
    }
    appendFacadeLog({
      scope: 'routing',
      level: 'e',
      slotId,
      message: `${method} wired "${wiredId}" not ready`,
      detail: `available: ${candidates.map((c) => c.pluginId).join(', ') || '-'}`,
    })
    void recordFacadeRoutingFailure({
      slotId,
      method,
      reason: 'wired_not_ready',
      wiredId,
      candidates: candidates.map((c) => c.pluginId),
    })
    throw new Error(
      `host slot ${slotId}: wired provider "${wiredId}" is not ready (available: ${candidates.map((c) => c.pluginId).join(', ')})`,
    )
  }

  if (candidates.length === 1) {
    return invokeWithLog<T>(slotId, method, candidates[0]!, params, startedAt)
  }

  if (pickerHandler) {
    const picked = await pickerHandler(
      candidates.map((c) => ({ pluginId: c.pluginId, label: c.pluginId })),
    )
    if (picked) {
      const hit = candidates.find((c) => c.pluginId === picked)
      if (hit) {
        return invokeWithLog<T>(slotId, method, hit, params, startedAt)
      }
    }
  }

  appendFacadeLog({
    scope: 'routing',
    level: 'w',
    slotId,
    message: `${method} multiple providers — pick one in settings`,
    detail: candidates.map((c) => c.pluginId).join(', '),
  })
  void recordFacadeRoutingFailure({
    slotId,
    method,
    reason: 'multiple',
    candidates: candidates.map((c) => c.pluginId),
  })
  throw new Error(
    `host slot ${slotId}: multiple providers (${candidates.map((c) => c.pluginId).join(', ')}) — pick one in settings`,
  )
}

export function resolveWiredLlmBackendId(
  settings: ApiSettings,
  prefer = prefersOfficialCloud(),
): string {
  const transport = effectiveAiTransport(settings, prefer)
  if (transport === 'off') return ''
  if (transport === 'ondevice') return ondeviceSlotBackendIdForSlot(HOST_SLOTS.chatReply)
  if (transport === 'pocket_proxy') return wiredLlmChatPluginId('pocket_proxy')
  return wiredLlmChatPluginId('byok')
}

export function resolveWiredSlmBackendId(): string {
  return ondeviceSlotBackendIdForSlot(HOST_SLOTS.chatReply)
}

export function resolveWiredSpeechAsrBackendId(): string {
  return resolveWiredSpeechAsrId()
}

export function resolveWiredSpeechTtsBackendId(): string {
  return resolveWiredSpeechTtsId()
}

/** official ↔ cloud-official; selfhost ↔ cloud-selfhost:{id}; offline → none. */
export function resolveWiredCloudBackendId(): string | null {
  const profile = getServiceProfile()
  if (profile === 'offline') return null
  return getActiveCloudBackendId()
}
