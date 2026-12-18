import { generateOnDeviceImage } from '../../../src/lib/image/ondevice/infer.ts'
import { IMAGE_ENGINE_PACK_ID } from '../../../src/lib/image/ondevice/engine.ts'
import { ImageEnginePanel } from './enginePanel.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { ondeviceEngineBySlot } from '../../../src/lib/capability/ondeviceEngines.generated.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { registerDeclaredEnginePair } from '../../../src/lib/capability/plugins/registerDeclaredEngine.ts'

function imageArgsFromCapability(params: unknown): {
  prompt: string
  size?: unknown
  packId?: string
  steps?: unknown
  cfg?: unknown
  seed?: unknown
  negativePrompt?: string
} {
  const root = params && typeof params === 'object' ? (params as Record<string, unknown>) : {}
  const body =
    root.body && typeof root.body === 'object'
      ? (root.body as Record<string, unknown>)
      : root
  return {
    prompt: typeof body.prompt === 'string' ? body.prompt : '',
    size: body.size,
    packId: typeof body.packId === 'string' ? body.packId : undefined,
    steps: body.steps,
    cfg: body.cfg,
    seed: body.seed,
    negativePrompt: typeof body.negativePrompt === 'string' ? body.negativePrompt : undefined,
  }
}

export function registerImageOnDevicePlugins(): void {
  const engine = ondeviceEngineBySlot(HOST_SLOTS.imageGenerate)
  if (!engine) throw new Error('image engine is not declared')
  registerDeclaredEnginePair({
    engine,
    space: HOST_SPACES.imageOnDevice,
    slotId: HOST_SLOTS.imageGenerate,
    engineTitleKey: 'settings.hostPlugin.imageOnDeviceEngine.title',
    engineSummaryKey: 'settings.hostPlugin.imageOnDeviceEngine.summary',
    facadeTitleKey: 'settings.hostPlugin.imageOnDevice.title',
    facadeSummaryKey: 'settings.hostPlugin.imageOnDevice.summary',
    invoke: async (method, params) => {
      if (method !== 'generate' && method !== 'image_generation') {
        throw new Error(`未知出图方法：${method}`)
      }
      const result = await generateOnDeviceImage(imageArgsFromCapability(params))
      return {
        ok: true,
        pngBase64: result.pngBase64,
        b64_json: result.pngBase64,
      }
    },
    contributions: [
      {
        point: 'ondevice.engine',
        id: IMAGE_ENGINE_PACK_ID,
        pluginId: engine.slotBackendId,
        order: 40,
        onDeviceEngine: {
          packId: IMAGE_ENGINE_PACK_ID,
          modality: 'image',
          titleKey: 'settings.ondeviceImage.engine',
          installedKey: 'settings.ondeviceImage.engineInstalled',
          removeConfirmKey: 'settings.modules.removeBody',
          openPage: 'modules-item',
          Panel: ImageEnginePanel,
        },
      },
    ],
  })
}