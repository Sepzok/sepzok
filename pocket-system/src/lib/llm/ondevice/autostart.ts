/**
 * On-device short reply auto-start: when the wired / requested model is installed
 * but not in RAM, load it right before the first chat so users stop hitting
 * "设备内模型还没准备好" and having to tap 启动 in Settings.
 *
 * Memory release stays with the existing on-device memory manager
 * (background / low-memory). This module only loads on demand.
 */
import { appendFacadeLog } from '../../capability/facadeLog.ts'
import {
  canUseOnDeviceLlm,
  loadOnDeviceLlmModel,
  readOnDeviceLlmRuntimeStatus,
  type OnDeviceLlmRuntimeStatus,
} from './infer.ts'
import { loadOnDeviceLlmPrefs, type OnDeviceLlmPrefs } from './prefs.ts'
import { resolveOnDeviceChatModelId } from './resolveChatModel.ts'
import {
  installedModelIdForCapabilityTier,
  isOnDeviceCapabilityTier,
} from './tiers.ts'

export function resolveOnDeviceAutoStartModelId(input: {
  requestedModelId?: string
  requestedTier?: string
  prefs: OnDeviceLlmPrefs
  runtime: OnDeviceLlmRuntimeStatus | null
}): string {
  const requested = input.requestedModelId?.trim() || ''
  if (requested) return requested
  const installed = [
    ...new Set([
      ...input.prefs.installedModelIds,
      ...(input.runtime?.installedModelIds ?? []),
    ]),
  ]
  const tier = input.requestedTier?.trim() || ''
  if (tier && isOnDeviceCapabilityTier(tier)) {
    return installedModelIdForCapabilityTier(tier, installed)
  }
  return resolveOnDeviceChatModelId({
    activeModelId: input.prefs.activeModelId,
    installedModelIds: installed,
    loadedModelId: input.runtime?.loadedModelId,
  })
}

export function shouldAutoStartOnDeviceLlm(input: {
  modelId: string | undefined
  canUse: boolean
  runtime: OnDeviceLlmRuntimeStatus | null
}): boolean {
  if (!input.modelId) return false
  if (!input.canUse) return false
  if (!input.runtime) return false
  if (input.runtime.llmStuck) return false
  return input.runtime.loadedModelId !== input.modelId
}

/**
 * Load the requested model when it is installed-but-not-loaded. No-op when
 * already loaded or when the native engine is unavailable. Throws when the
 * load fails. Returns true when it actually started a load.
 */
export async function autoStartOnDeviceLlm(
  modelId: string,
  slotId: string,
): Promise<boolean> {
  const canUse = canUseOnDeviceLlm()
  const runtime = canUse ? readOnDeviceLlmRuntimeStatus() : null
  if (!shouldAutoStartOnDeviceLlm({ modelId, canUse, runtime })) {
    return false
  }
  appendFacadeLog({
    scope: 'autostart',
    level: 'w',
    pluginId: modelId,
    slotId,
    message: `llm model ${modelId} not loaded → auto load`,
  })
  try {
    await loadOnDeviceLlmModel(modelId)
  } catch (err) {
    appendFacadeLog({
      scope: 'autostart',
      level: 'e',
      pluginId: modelId,
      slotId,
      message: 'llm auto load failed',
      detail: err instanceof Error ? err.message : String(err ?? ''),
    })
    throw err
  }
  appendFacadeLog({
    scope: 'autostart',
    pluginId: modelId,
    slotId,
    message: `llm model ${modelId} loaded`,
  })
  return true
}

export function resolveAndAutoStartOnDeviceLlm(
  requestedModelId: string | undefined,
  slotId: string,
  requestedTier?: string,
): Promise<{ modelId: string; started: boolean }> {
  const canUse = canUseOnDeviceLlm()
  const runtime = canUse ? readOnDeviceLlmRuntimeStatus() : null
  const modelId = resolveOnDeviceAutoStartModelId({
    requestedModelId,
    requestedTier,
    prefs: loadOnDeviceLlmPrefs(),
    runtime,
  })
  if (!modelId) return Promise.resolve({ modelId: '', started: false })
  return autoStartOnDeviceLlm(modelId, slotId).then((started) => ({ modelId, started }))
}
