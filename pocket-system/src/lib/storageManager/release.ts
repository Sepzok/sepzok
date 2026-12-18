import { clearAppStorage } from '../db.ts'
import { removeOnDeviceAssetKitPack } from '../assetKits/ondevice.ts'
import { removeOnDeviceImageEngine, removeOnDeviceImagePack } from '../image/ondevice/infer.ts'
import { removeOnDeviceOcrEngine, removeOnDeviceOcrPack } from '../ocr/ondevice/infer.ts'
import { removeOnDeviceDetectPack } from '../detect/ondevice/infer.ts'
import { removeOnDevicePack } from '../ondevice/packDownload.ts'
import { removeOnDeviceLlmEngine, removeOnDeviceLlmModel } from '../llm/ondevice/infer.ts'
import { releaseOnDeviceMemory } from '../ondevice/memory.ts'
import { clearTtsClipCache } from '../speech/speechBridge.generated.ts'
import {
  removeOnDeviceEmotionEngine,
  removeOnDeviceSpeechEngine,
  removeOnDeviceSpeechPack,
} from '../speech/speechBridge.generated.ts'
import { parseStorageItemId } from './ids.ts'

export type StorageReleaseDeps = {
  unloadRam: (target: {
    llm?: boolean
    speechAsr?: boolean
    speechTts?: boolean
    image?: boolean
  }) => void
  clearTts: (appId: string) => Promise<void>
  clearAppData: (appId: string) => Promise<void>
  removeLlmPack: (id: string) => void
  removeSpeechPack: (id: string) => void
  removeSpeechEngine: () => void
  removeEmotionEngine: () => void
  removeImagePack: (id: string) => void
  removeImageEngine: () => void
  removeOcrPack: (id: string) => void
  removeOcrEngine: () => void
  removeDetectPack: (id: string) => void
  removeDecisionPack: (id: string) => void
  removeLlmEngine: (id: string) => void
  removeAssetKitCore: () => void
}

export function defaultStorageReleaseDeps(): StorageReleaseDeps {
  return {
    unloadRam: (target) => {
      releaseOnDeviceMemory(target)
    },
    clearTts: async (appId) => {
      await clearTtsClipCache({ appId })
    },
    clearAppData: (appId) => clearAppStorage(appId),
    removeLlmPack: (id) => removeOnDeviceLlmModel(id),
    removeSpeechPack: (id) => removeOnDeviceSpeechPack(id),
    removeSpeechEngine: () => removeOnDeviceSpeechEngine(),
    removeEmotionEngine: () => removeOnDeviceEmotionEngine(),
    removeImagePack: (id) => removeOnDeviceImagePack(id),
    removeImageEngine: () => removeOnDeviceImageEngine(),
    removeOcrPack: (id) => removeOnDeviceOcrPack(id),
    removeOcrEngine: () => removeOnDeviceOcrEngine(),
    removeDetectPack: (id) => removeOnDeviceDetectPack(id),
    removeDecisionPack: (id) => removeOnDevicePack(id),
    removeLlmEngine: (id) => removeOnDeviceLlmEngine(id),
    removeAssetKitCore: () => removeOnDeviceAssetKitPack(),
  }
}

export class StorageReleaseError extends Error {
  readonly code: string
  constructor(message: string, code = 'storage_release') {
    super(message)
    this.name = 'StorageReleaseError'
    this.code = code
  }
}

async function releaseOne(id: string, deps: StorageReleaseDeps): Promise<void> {
  const parsed = parseStorageItemId(id)
  if (!parsed) {
    throw new StorageReleaseError(`unknown storage item: ${id}`, 'unknown_item')
  }
  const { kind, sourceId } = parsed
  switch (kind) {
    case 'ram-llm':
      deps.unloadRam({ llm: true })
      return
    case 'ram-asr':
      deps.unloadRam({ speechAsr: true })
      return
    case 'ram-tts':
      deps.unloadRam({ speechTts: true })
      return
    case 'ram-image':
      deps.unloadRam({ image: true })
      return
    case 'tts-cache':
      await deps.clearTts(sourceId)
      return
    case 'app-data':
      await deps.clearAppData(sourceId)
      return
    case 'llm-pack':
      deps.removeLlmPack(sourceId)
      return
    case 'speech-pack':
      deps.removeSpeechPack(sourceId)
      return
    case 'speech-engine':
      deps.removeSpeechEngine()
      return
    case 'emotion-engine':
      deps.removeEmotionEngine()
      return
    case 'image-pack':
      deps.removeImagePack(sourceId)
      return
    case 'image-engine':
      deps.removeImageEngine()
      return
    case 'ocr-pack':
      deps.removeOcrPack(sourceId)
      return
    case 'ocr-engine':
      deps.removeOcrEngine()
      return
    case 'detect-pack':
      deps.removeDetectPack(sourceId)
      return
    case 'decision-pack':
      deps.removeDecisionPack(sourceId)
      return
    case 'llm-engine':
      deps.removeLlmEngine(sourceId)
      return
    case 'asset-kit-core':
      deps.removeAssetKitCore()
      return
    default: {
      const _never: never = kind
      throw new StorageReleaseError(`unhandled kind: ${_never}`, 'unknown_item')
    }
  }
}

/** Release one or many items. Disk clear does not uninstall apps. */
export async function releaseStorageItems(
  ids: readonly string[],
  deps: StorageReleaseDeps = defaultStorageReleaseDeps(),
): Promise<void> {
  if (!ids.length) return
  for (const id of ids) {
    await releaseOne(id, deps)
  }
}
