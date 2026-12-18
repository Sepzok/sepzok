/**
 * One SPA entry for on-device pack download / cancel / remove.
 * Routes by packId to the existing speech / image / llm RPCs. No extra host bridge.
 */
import { t } from '../i18n/runtime.ts'
import {
  allowOfficialHostUrl,
  officialNetworkAllowed,
} from '../cloud/officialNetwork.ts'
import {
  cancelOnDeviceAssetKitDownload,
  removeOnDeviceAssetKitPack,
  startOnDeviceAssetKitDownload,
} from '../assetKits/ondevice.ts'
import { isWebglCoreOnDevicePackId } from '../assetKits/webglCorePack.ts'
import {
  downloadUrlsForImagePack,
  getOnDeviceImagePack,
} from '../image/ondevice/catalog.ts'
import {
  IMAGE_ENGINE_PACK_ID,
  IMAGE_ENGINE_URL,
} from '../image/ondevice/engine.ts'
import {
  OCR_ENGINE_PACK_ID,
  OCR_ENGINE_URL,
} from '../ocr/ondevice/engine.ts'
import {
  downloadUrlsForOcrPack,
  getOcrPack,
} from '../ocr/ondevice/packs.ts'
import { getDetectPack, downloadUrlsForDetectPack } from '../detect/ondevice/packs.ts'
import {
  contributedDownloadUrls,
  contributedKindForPackId,
  contributedPackById,
} from './contributedPacks.ts'
import {
  cancelContributedPackDownload,
  removeContributedPack,
  startContributedPackDownload,
} from '../capability/contributedPackRuntime.ts'
import {
  cancelOnDeviceOcrDownload,
  cancelOnDeviceOcrEngineDownload,
  readOnDeviceOcrEngineStatus,
  removeOnDeviceOcrEngine,
  removeOnDeviceOcrPack,
  startOnDeviceOcrDownload,
  startOnDeviceOcrEngineDownload,
} from '../ocr/ondevice/infer.ts'
import {
  cancelOnDeviceDetectDownload,
  removeOnDeviceDetectPack,
  startOnDeviceDetectDownload,
} from '../detect/ondevice/infer.ts'
import {
  cancelOnDeviceImageDownload,
  cancelOnDeviceImageEngineDownload,
  readOnDeviceImageEngineStatus,
  removeOnDeviceImageEngine,
  removeOnDeviceImagePack,
  startOnDeviceImageDownload,
  startOnDeviceImageEngineDownload,
} from '../image/ondevice/infer.ts'
import { ENGINE_PACK_IDS } from '../capability/modules/ids.ts'
import {
  getOnDeviceModel,
  isToolOnlyOnDeviceModel,
  onDeviceDownloadUrls,
} from '../llm/ondevice/catalog.ts'
import { LLM_ENGINE_PACK_ID, LLM_ENGINE_URL } from '../llm/ondevice/engine.ts'
import {
  cancelOnDeviceLlmDownload,
  cancelOnDeviceLlmEngineDownload,
  readOnDeviceLlmEngineStatus,
  removeOnDeviceLlmEngine,
  removeOnDeviceLlmModel,
  startOnDeviceLlmDownload,
  startOnDeviceLlmEngineDownload,
} from '../llm/ondevice/infer.ts'
import {
  isOnDeviceLlmNativeEnginePackId,
  nativeLlmEnginePack,
  toolLlmEnginePackId,
} from '../llm/ondevice/nativeEngines.ts'
import {
  EMOTION_ENGINE_URL,
  isEmotionEnginePackId,
} from '../speech/speechBridge.generated.ts'
import { SPEECH_ENGINE_PACK_ID, SPEECH_ENGINE_URL } from '../speech/speechBridge.generated.ts'
import {
  cancelOnDeviceSpeechDownload,
  cancelOnDeviceSpeechEngineDownload,
  readOnDeviceSpeechEngineStatus,
  readOnDeviceSpeechRuntimeStatus,
  removeOnDeviceEmotionEngine,
  removeOnDeviceSpeechEngine,
  removeOnDeviceSpeechPack,
  startOnDeviceEmotionEngineDownload,
  startOnDeviceSpeechDownload,
  startOnDeviceSpeechEngineDownload,
} from '../speech/speechBridge.generated.ts'
import {
  getSpeechPack,
  isEmotionRuntimePack,
  resolveSpeechPackDownloadUrl,
} from '../speech/speechBridge.generated.ts'

const ON_DEVICE_PACK_KINDS = [
  'speech-engine',
  'speech',
  'emotion',
  'image-engine',
  'image',
  'ocr-engine',
  'ocr',
  'detect',
  'decision',
  'decision-tokenizer-engine',
  'llm-engine',
  'llm',
  'asset-kit',
] as const

export type OnDevicePackKind = (typeof ON_DEVICE_PACK_KINDS)[number]

function isOnDevicePackKind(kind: string): kind is OnDevicePackKind {
  return (ON_DEVICE_PACK_KINDS as readonly string[]).includes(kind)
}

export function resolveOnDevicePackKind(packId: string): OnDevicePackKind | null {
  const id = packId.trim()
  if (!id) return null
  if (id === SPEECH_ENGINE_PACK_ID) return 'speech-engine'
  if (id === IMAGE_ENGINE_PACK_ID) return 'image-engine'
  if (id === OCR_ENGINE_PACK_ID) return 'ocr-engine'
  if (getOcrPack(id)) return 'ocr'
  if (getDetectPack(id)) return 'detect'
  const contributedKind = contributedKindForPackId(id)
  if (contributedKind && isOnDevicePackKind(contributedKind)) return contributedKind
  if (isOnDeviceLlmNativeEnginePackId(id)) return 'llm-engine'
  if (isWebglCoreOnDevicePackId(id)) return 'asset-kit'
  if (isEmotionEnginePackId(id)) return 'emotion'
  if (getSpeechPack(id)) return 'speech'
  if (getOnDeviceImagePack(id)) return 'image'
  if (getOnDeviceModel(id)) return 'llm'
  return null
}

export function isOnDeviceEnginePackId(packId: string): boolean {
  return (ENGINE_PACK_IDS as readonly string[]).includes(packId)
}

export function isOnDeviceEngineInstalled(packId: string): boolean {
  switch (resolveOnDevicePackKind(packId)) {
    case 'speech-engine':
      return Boolean(readOnDeviceSpeechEngineStatus()?.installed)
    case 'emotion': {
      const packs = readOnDeviceSpeechRuntimeStatus()?.installedPackIds ?? []
      return packs.some((id) => isEmotionEnginePackId(id))
    }
    case 'image-engine':
      return Boolean(readOnDeviceImageEngineStatus()?.installed)
    case 'ocr-engine':
      return Boolean(readOnDeviceOcrEngineStatus()?.installed)
    case 'llm-engine':
      return Boolean(readOnDeviceLlmEngineStatus(packId)?.installed)
    default:
      return false
  }
}

/** Engine packs a model download must queue first. Engines themselves have none. */
export function onDevicePackDependencies(packId: string): string[] {
  const kind = resolveOnDevicePackKind(packId)
  if (!kind || isOnDeviceEnginePackId(packId)) return []
  if (kind === 'speech') {
    if (isEmotionRuntimePack(packId)) return []
    return [SPEECH_ENGINE_PACK_ID]
  }
  if (kind === 'llm') {
    if (!isToolOnlyOnDeviceModel(packId)) return [LLM_ENGINE_PACK_ID]
    const toolEngine = toolLlmEnginePackId()
    return toolEngine ? [toolEngine] : []
  }
  if (kind === 'image') return [IMAGE_ENGINE_PACK_ID]
  if (kind === 'ocr') return [OCR_ENGINE_PACK_ID]
  if (kind === 'detect') return [OCR_ENGINE_PACK_ID]
  const contributed = contributedPackById(packId)
  if (contributed) return [...contributed.dependsOnPackIds]
  return []
}

export function expandOnDeviceDownloadIds(
  packId: string,
  installed: (id: string) => boolean = isOnDeviceEngineInstalled,
): string[] {
  const id = packId.trim()
  if (!id) return []
  if (isOnDeviceEnginePackId(id) && installed(id)) return []
  return [...onDevicePackDependencies(id).filter((dep) => !installed(dep)), id]
}

/** Canceling an engine also stops models still waiting on it. */
export function expandOnDeviceCancelIds(
  packIds: string[],
  items: { id: string; phase: string }[],
): string[] {
  const out = new Set<string>()
  for (const raw of packIds) {
    const id = raw.trim()
    if (id) out.add(id)
  }
  for (const id of [...out]) {
    if (!isOnDeviceEnginePackId(id)) continue
    for (const row of items) {
      if (row.phase !== 'queued' && row.phase !== 'downloading') continue
      if (onDevicePackDependencies(row.id).includes(id)) out.add(row.id)
    }
  }
  return [...out]
}

function rawOnDevicePackUrls(packId: string): string[] {
  const contributed = contributedDownloadUrls(packId)
  if (contributed) return contributed
  const kind = resolveOnDevicePackKind(packId)
  switch (kind) {
    case 'llm': {
      const entry = getOnDeviceModel(packId)
      if (!entry || entry.packSource === 'bundled') return ['bundled']
      return onDeviceDownloadUrls(entry)
    }
    case 'llm-engine': {
      if (packId === LLM_ENGINE_PACK_ID) return [LLM_ENGINE_URL]
      const native = nativeLlmEnginePack(packId)
      return native ? [native.url] : []
    }
    case 'speech-engine':
      return [SPEECH_ENGINE_URL]
    case 'emotion':
      return [EMOTION_ENGINE_URL]
    case 'image-engine':
      return [IMAGE_ENGINE_URL]
    case 'ocr-engine':
      return [OCR_ENGINE_URL]
    case 'image': {
      const pack = getOnDeviceImagePack(packId)
      return pack ? downloadUrlsForImagePack(pack) : []
    }
    case 'ocr': {
      const pack = getOcrPack(packId)
      return pack ? downloadUrlsForOcrPack(pack) : []
    }
    case 'detect': {
      const pack = getDetectPack(packId)
      return pack ? downloadUrlsForDetectPack(pack) : []
    }
    case 'speech': {
      const pack = getSpeechPack(packId)
      if (!pack) return []
      const resolved = resolveSpeechPackDownloadUrl(pack)
      return 'url' in resolved ? [resolved.url] : []
    }
    case 'asset-kit':
      return []
    default:
      return []
  }
}

/** Stop the native download when every URL is a Sepzok host this build must not touch. */
export function refuseBlockedOfficialPackDownload(packId: string): void {
  if (officialNetworkAllowed()) return
  const raw = rawOnDevicePackUrls(packId)
  if (raw.includes('bundled')) return
  const kept = raw
    .map((url) => allowOfficialHostUrl(url, false))
    .filter((url) => url.length > 0)
  if (kept.length === 0) {
    throw new Error(t('settings.ondevice.downloadUnavailable'))
  }
}

export function startOnDevicePackDownload(packId: string): void {
  refuseBlockedOfficialPackDownload(packId)
  if (contributedPackById(packId)) {
    startContributedPackDownload(packId)
    return
  }
  switch (resolveOnDevicePackKind(packId)) {
    case 'speech-engine':
      startOnDeviceSpeechEngineDownload()
      return
    case 'image-engine':
      startOnDeviceImageEngineDownload()
      return
    case 'ocr-engine':
      startOnDeviceOcrEngineDownload()
      return
    case 'llm-engine':
      startOnDeviceLlmEngineDownload(packId)
      return
    case 'emotion':
      startOnDeviceEmotionEngineDownload()
      return
    case 'speech':
      startOnDeviceSpeechDownload(packId)
      return
    case 'image':
      startOnDeviceImageDownload(packId)
      return
    case 'ocr':
      startOnDeviceOcrDownload(packId)
      return
    case 'detect':
      startOnDeviceDetectDownload(packId)
      return
    case 'llm':
      startOnDeviceLlmDownload(packId)
      return
    case 'asset-kit':
      startOnDeviceAssetKitDownload()
      return
    default:
      throw new Error(t('settings.ondevice.downloadFailed'))
  }
}

export function cancelOnDevicePackDownload(packId: string): void {
  if (contributedPackById(packId)) {
    cancelContributedPackDownload(packId)
    return
  }
  switch (resolveOnDevicePackKind(packId)) {
    case 'speech-engine':
      cancelOnDeviceSpeechEngineDownload()
      return
    case 'image-engine':
      cancelOnDeviceImageEngineDownload()
      return
    case 'ocr-engine':
      cancelOnDeviceOcrEngineDownload()
      return
    case 'llm-engine':
      cancelOnDeviceLlmEngineDownload(packId)
      return
    case 'emotion':
    case 'speech':
      cancelOnDeviceSpeechDownload(packId)
      return
    case 'image':
      cancelOnDeviceImageDownload(packId)
      return
    case 'ocr':
      cancelOnDeviceOcrDownload(packId)
      return
    case 'detect':
      cancelOnDeviceDetectDownload(packId)
      return
    case 'llm':
      cancelOnDeviceLlmDownload(packId)
      return
    case 'asset-kit':
      cancelOnDeviceAssetKitDownload()
      return
    default:
      throw new Error(t('settings.ondevice.downloadFailed'))
  }
}

export function removeOnDevicePack(packId: string): void {
  if (contributedPackById(packId)) {
    removeContributedPack(packId)
    return
  }
  switch (resolveOnDevicePackKind(packId)) {
    case 'speech-engine':
      removeOnDeviceSpeechEngine()
      return
    case 'image-engine':
      removeOnDeviceImageEngine()
      return
    case 'ocr-engine':
      removeOnDeviceOcrEngine()
      return
    case 'llm-engine':
      removeOnDeviceLlmEngine(packId)
      return
    case 'emotion':
      removeOnDeviceEmotionEngine()
      return
    case 'speech':
      removeOnDeviceSpeechPack(packId)
      return
    case 'image':
      removeOnDeviceImagePack(packId)
      return
    case 'ocr':
      removeOnDeviceOcrPack(packId)
      return
    case 'detect':
      removeOnDeviceDetectPack(packId)
      return
    case 'llm':
      removeOnDeviceLlmModel(packId)
      return
    case 'asset-kit':
      removeOnDeviceAssetKitPack()
      return
    default:
      throw new Error(t('settings.ondevice.downloadFailed'))
  }
}
