import { detectOnDeviceStill } from '../../../src/lib/detect/ondevice/infer.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { ondeviceEngineBySlot } from '../../../src/lib/capability/ondeviceEngines.generated.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { registerDeclaredEnginePair } from '../../../src/lib/capability/plugins/registerDeclaredEngine.ts'

function detectArgsFromCapability(params: unknown): {
  source: unknown
  kinds?: unknown
} {
  const root = params && typeof params === 'object' ? (params as Record<string, unknown>) : {}
  const body =
    root.body && typeof root.body === 'object'
      ? (root.body as Record<string, unknown>)
      : root
  return {
    source: body.source,
    kinds: body.kinds,
  }
}

export function registerDetectOnDevicePlugins(): void {
  const engine = ondeviceEngineBySlot(HOST_SLOTS.visionDetect)
  if (!engine) throw new Error('detect engine is not declared')
  registerDeclaredEnginePair({
    engine,
    space: HOST_SPACES.visionDetect,
    slotId: HOST_SLOTS.visionDetect,
    engineTitleKey: 'settings.hostPlugin.detectOnDeviceEngine.title',
    engineSummaryKey: 'settings.hostPlugin.detectOnDeviceEngine.summary',
    facadeTitleKey: 'settings.hostPlugin.detectOnDevice.title',
    facadeSummaryKey: 'settings.hostPlugin.detectOnDevice.summary',
    invoke: async (method, params) => {
      if (method !== 'detect') {
        throw new Error(`未知识别方法：${method}`)
      }
      return detectOnDeviceStill(detectArgsFromCapability(params))
    },
  })
}