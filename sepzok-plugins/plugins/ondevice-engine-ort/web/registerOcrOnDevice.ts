import { recognizeOnDeviceOcr } from '../../../src/lib/ocr/ondevice/infer.ts'
import { OCR_ENGINE_PACK_ID } from '../../../src/lib/ocr/ondevice/engine.ts'
import { OcrEnginePanel } from './enginePanel.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { ondeviceEngineBySlot } from '../../../src/lib/capability/ondeviceEngines.generated.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { registerDeclaredEnginePair } from '../../../src/lib/capability/plugins/registerDeclaredEngine.ts'

function ocrArgsFromCapability(params: unknown): {
  source: unknown
  packId?: string
} {
  const root = params && typeof params === 'object' ? (params as Record<string, unknown>) : {}
  const body =
    root.body && typeof root.body === 'object'
      ? (root.body as Record<string, unknown>)
      : root
  return {
    source: body.source,
    packId: typeof body.packId === 'string' ? body.packId : undefined,
  }
}

export function registerOcrOnDevicePlugins(): void {
  const engine = ondeviceEngineBySlot(HOST_SLOTS.visionOcr)
  if (!engine) throw new Error('ocr engine is not declared')
  registerDeclaredEnginePair({
    engine,
    space: HOST_SPACES.visionOcr,
    slotId: HOST_SLOTS.visionOcr,
    engineTitleKey: 'settings.hostPlugin.ocrOnDeviceEngine.title',
    engineSummaryKey: 'settings.hostPlugin.ocrOnDeviceEngine.summary',
    facadeTitleKey: 'settings.hostPlugin.ocrOnDevice.title',
    facadeSummaryKey: 'settings.hostPlugin.ocrOnDevice.summary',
    invoke: async (method, params) => {
      if (method !== 'recognize' && method !== 'ocr') {
        throw new Error(`未知识别方法：${method}`)
      }
      return recognizeOnDeviceOcr(ocrArgsFromCapability(params))
    },
    contributions: [
      {
        point: 'ondevice.engine',
        id: OCR_ENGINE_PACK_ID,
        pluginId: engine.slotBackendId,
        order: 50,
        onDeviceEngine: {
          packId: OCR_ENGINE_PACK_ID,
          modality: 'ocr',
          titleKey: 'settings.ondeviceOcr.engine',
          installedKey: 'settings.ondeviceOcr.engineInstalled',
          removeConfirmKey: 'settings.modules.removeBody',
          openPage: 'modules-item',
          Panel: OcrEnginePanel,
        },
      },
    ],
  })
}