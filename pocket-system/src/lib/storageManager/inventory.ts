import { getAppStorageSnapshot, listApps } from '../db.ts'
import { IMAGE_ENGINE_PACK_ID } from '../image/ondevice/engine.ts'
import { OCR_ENGINE_PACK_ID } from '../ocr/ondevice/engine.ts'
import { WEBGL_CORE_ONDEVICE_PACK_ID } from '../assetKits/webglCorePack.ts'
import { getOnDeviceModel } from '../llm/ondevice/catalog.ts'
import { LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import { nativeLlmEnginePack } from '../llm/ondevice/nativeEngines.ts'
import {
  canUseOnDeviceMemoryBridge,
  readOnDeviceMemoryStatus,
  type OnDeviceMemoryStatus,
} from '../ondevice/memory.ts'
import { HOST_TTS_CACHE_APP_ID, ttsClipCacheBytesByAppId } from '../speech/speechBridge.generated.ts'
import { SPEECH_ENGINE_PACK_ID } from '../speech/speechBridge.generated.ts'
import { EMOTION_ENGINE_PACK_ID } from '../speech/speechBridge.generated.ts'
import {
  storageItemAction,
  storageItemGroup,
  storageItemId,
  type StorageItemKind,
} from './ids.ts'
import { canUseOnDeviceStorageBridge, readNativeDiskInventory } from './native.ts'
import type { NativeDiskItem, StorageAppRow, StorageInventory, StorageItem } from './types.ts'

export type StorageInventoryDeps = {
  listApps: () => Promise<StorageAppRow[]>
  appStorageBytes: (appId: string) => Promise<number>
  ttsBytesByApp: () => Promise<Map<string, number>>
  memoryStatus: () => OnDeviceMemoryStatus | null
  canUseMemory: () => boolean
  nativeDiskItems: () => NativeDiskItem[]
  canUseNativeDisk: () => boolean
  webQuota: () => Promise<{ used: number; quota: number } | null>
}

function item(
  kind: StorageItemKind,
  sourceId: string,
  bytes: number | null,
  extra: Pick<StorageItem, 'titleKey' | 'title' | 'hintKey'> = {},
): StorageItem {
  return {
    id: storageItemId(kind, sourceId),
    kind,
    group: storageItemGroup(kind),
    action: storageItemAction(kind),
    sourceId,
    bytes,
    ...extra,
  }
}

async function defaultAppStorageBytes(appId: string): Promise<number> {
  const snap = await getAppStorageSnapshot(appId)
  const encoder = new TextEncoder()
  let bytes = 0
  for (const [key, value] of Object.entries(snap)) {
    bytes += encoder.encode(key).byteLength
    if (typeof value === 'string') bytes += encoder.encode(value).byteLength
  }
  return bytes
}

async function defaultWebQuota(): Promise<{ used: number; quota: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null
  try {
    const estimate = await navigator.storage.estimate()
    const used = estimate.usage ?? 0
    const quota = estimate.quota ?? 0
    if (!Number.isFinite(used) || !Number.isFinite(quota)) return null
    return { used, quota }
  } catch {
    return null
  }
}

export function defaultStorageInventoryDeps(): StorageInventoryDeps {
  return {
    listApps: () => listApps(),
    appStorageBytes: defaultAppStorageBytes,
    ttsBytesByApp: () => ttsClipCacheBytesByAppId(),
    memoryStatus: () => readOnDeviceMemoryStatus(),
    canUseMemory: () => canUseOnDeviceMemoryBridge(),
    nativeDiskItems: () => readNativeDiskInventory(),
    canUseNativeDisk: () => canUseOnDeviceStorageBridge(),
    webQuota: defaultWebQuota,
  }
}

function ramRows(status: OnDeviceMemoryStatus): StorageItem[] {
  const rows: StorageItem[] = []
  if (status.loadedLlmModelId) {
    const model = getOnDeviceModel(status.loadedLlmModelId)
    rows.push(
      item('ram-llm', status.loadedLlmModelId, null, {
        titleKey: model?.titleKey ?? 'settings.ondeviceMemory.llmLoaded',
      }),
    )
  }
  if (status.loadedAsrPackId) {
    rows.push(
      item('ram-asr', status.loadedAsrPackId, null, {
        titleKey: `settings.speech.pack.${status.loadedAsrPackId}.title`,
      }),
    )
  }
  if (status.loadedTtsPackId) {
    rows.push(
      item('ram-tts', status.loadedTtsPackId, null, {
        titleKey: `settings.speech.pack.${status.loadedTtsPackId}.title`,
      }),
    )
  }
  if (status.loadedImagePackId) {
    rows.push(
      item('ram-image', status.loadedImagePackId, null, {
        titleKey: 'settings.ondeviceImage.runtime',
      }),
    )
  }
  return rows
}

function nativeTitle(kind: StorageItemKind, sourceId: string): Pick<StorageItem, 'titleKey'> {
  if (kind === 'llm-pack') {
    const model = getOnDeviceModel(sourceId)
    return {
      titleKey: model?.titleKey ?? 'settings.storage.llmPack.unlisted',
    }
  }
  if (kind === 'speech-pack') {
    return { titleKey: `settings.speech.pack.${sourceId}.title` }
  }
  if (kind === 'speech-engine' || sourceId === SPEECH_ENGINE_PACK_ID) {
    return { titleKey: 'settings.page.speech.engine' }
  }
  if (kind === 'emotion-engine' || sourceId === EMOTION_ENGINE_PACK_ID) {
    return { titleKey: 'settings.page.speech.emotionEngine' }
  }
  if (kind === 'image-engine' || sourceId === IMAGE_ENGINE_PACK_ID) {
    return { titleKey: 'settings.ondeviceImage.engine' }
  }
  if (kind === 'ocr-engine' || sourceId === OCR_ENGINE_PACK_ID) {
    return { titleKey: 'settings.ondeviceOcr.engine' }
  }
  if (kind === 'llm-engine' || sourceId === LLM_ENGINE_PACK_ID) {
    const native = nativeLlmEnginePack(sourceId)
    return { titleKey: native?.titleKey ?? 'settings.ondevice.engine' }
  }
  if (kind === 'asset-kit-core' || sourceId === WEBGL_CORE_ONDEVICE_PACK_ID) {
    return { titleKey: 'settings.storage.kind.assetKitCore' }
  }
  if (kind === 'image-pack') {
    return { titleKey: 'settings.ondeviceImage.runtime' }
  }
  if (kind === 'ocr-pack') {
    return { titleKey: 'settings.page.ai.ondeviceOcr' }
  }
  if (kind === 'detect-pack') {
    return { titleKey: 'settings.ondeviceDetect.title' }
  }
  if (kind === 'decision-pack') {
    return { titleKey: 'settings.ondeviceDecision.title' }
  }
  return { titleKey: 'settings.storage.kind.pack' }
}

/**
 * Per-source occupancy. Must not collapse to navigator.storage.estimate().
 */
export async function gatherStorageInventory(
  deps: StorageInventoryDeps = defaultStorageInventoryDeps(),
): Promise<StorageInventory> {
  const items: StorageItem[] = []

  let ram: StorageInventory['ram'] = null
  if (deps.canUseMemory()) {
    const status = deps.memoryStatus()
    if (status) {
      ram = {
        available: true,
        totalRamMb: status.totalRamMb,
        availMb: status.availMb,
        processPssMb: status.processPssMb,
      }
      items.push(...ramRows(status))
    }
  }

  const ttsMap = await deps.ttsBytesByApp()
  const apps = await deps.listApps()
  const appName = new Map(apps.map((app) => [app.id, app.name]))
  for (const [appId, bytes] of ttsMap) {
    if (bytes <= 0) continue
    const named = appName.get(appId)?.trim()
    items.push(
      item('tts-cache', appId, bytes, {
        titleKey:
          appId === HOST_TTS_CACHE_APP_ID
            ? 'settings.storage.ttsCacheHost'
            : named
              ? undefined
              : 'settings.storage.ttsCache',
        title:
          appId !== HOST_TTS_CACHE_APP_ID && named
            ? named
            : undefined,
        hintKey:
          appId === HOST_TTS_CACHE_APP_ID
            ? undefined
            : 'settings.storage.ttsCacheHint',
      }),
    )
  }

  for (const app of apps) {
    const bytes = await deps.appStorageBytes(app.id)
    if (bytes <= 0) continue
    items.push(
      item('app-data', app.id, bytes, {
        title: app.name.trim() || app.id,
        hintKey: 'settings.storage.appDataHint',
      }),
    )
  }

  if (deps.canUseNativeDisk()) {
    for (const row of deps.nativeDiskItems()) {
      items.push(item(row.kind, row.id, row.bytes, nativeTitle(row.kind, row.id)))
    }
  }

  const webQuota = deps.canUseNativeDisk() ? null : await deps.webQuota()

  return { items, webQuota, ram }
}
