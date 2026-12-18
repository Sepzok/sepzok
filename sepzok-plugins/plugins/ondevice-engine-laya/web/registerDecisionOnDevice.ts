import { invokeContributedSystemOne } from '../../../src/lib/capability/contributedPackRuntime.ts'
import { HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { ondeviceEngineBySlot } from '../../../src/lib/capability/ondeviceEngines.generated.ts'
import { HOST_SLOTS } from '../../../src/lib/capability/slots.ts'
import { registerDeclaredEnginePair } from '../../../src/lib/capability/plugins/registerDeclaredEngine.ts'

function systemOneArgs(params: unknown): {
  state: unknown
  questions: Record<string, unknown>
  packId?: string
} {
  const root = params && typeof params === 'object' ? (params as Record<string, unknown>) : {}
  const body =
    root.body && typeof root.body === 'object'
      ? (root.body as Record<string, unknown>)
      : root
  const questions =
    body.questions && typeof body.questions === 'object'
      ? (body.questions as Record<string, unknown>)
      : {}
  return {
    state: body.state,
    questions,
    packId: typeof body.packId === 'string' ? body.packId : undefined,
  }
}

export function registerDecisionOnDevicePlugins(): void {
  const engine = ondeviceEngineBySlot(HOST_SLOTS.decisionEngine)
  if (!engine) throw new Error('decision engine is not declared')
  registerDeclaredEnginePair({
    engine,
    space: HOST_SPACES.decisionEngine,
    slotId: HOST_SLOTS.decisionEngine,
    engineTitleKey: 'settings.hostPlugin.decisionOnDeviceEngine.title',
    engineSummaryKey: 'settings.hostPlugin.decisionOnDeviceEngine.summary',
    facadeTitleKey: 'settings.hostPlugin.decisionOnDevice.title',
    facadeSummaryKey: 'settings.hostPlugin.decisionOnDevice.summary',
    invoke: async (method, params) => {
      if (method !== 'systemOne') {
        throw new Error(`未知决策方法：${method}`)
      }
      return invokeContributedSystemOne(HOST_SPACES.decisionEngine, systemOneArgs(params))
    },
  })
}