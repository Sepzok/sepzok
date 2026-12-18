import { resolveLlmOndevice, watchDeclaredFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerSlotArchitectures } from '../../../../src/lib/modelSlots/slotArch.ts'
import { modulesHubNavContribution } from '../../../speech-capture/web/modulesHubNavContribution.ts'

export const unitContributes = {
  fiberId: 'sepzok-reply',
  llmForm: 'ondevice',
  backendId: 'llamacpp',
  need: 'chat',
  weightKind: 'gguf',
  deviceFit: { abi: ['arm64-v8a'], minTotalRamMb: 1024 },
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveLlmOndevice,
  id: 'llm-ondevice-llamacpp',
  kind: 'llm-provider',
  space: HOST_SPACES.chatOnDevice,
  provides: [HOST_SPACES.chatOnDevice],
  requires: [],
  layer: 'L0',
  titleKey: 'settings.hostPlugin.llmOnDevice.title',
  summaryKey: 'settings.hostPlugin.llmOnDevice.summary',
  readFiberState: (input) => watchDeclaredFiber(resolveLlmOndevice, { id: 'llm-ondevice-llamacpp', kind: 'llm-provider', fiberId: 'sepzok-reply' })(input),
}

const TEXT_ARCH = [
  'qwen35',
  'qwen2',
  'qwen3',
  'qwen2vl',
  'llama',
  'gemma3',
  'gemma',
  'minicpm',
  'phi3',
  'smollm',
] as const

const VISION_ARCH = ['qwen35', 'qwen2vl', 'gemma3'] as const

export function installLlamaCppSlotArchitectures(): void {
  registerSlotArchitectures({ text: TEXT_ARCH, vision: VISION_ARCH })
}

installLlamaCppSlotArchitectures()

export const hostRegistration: HostUnitRegistration = {
  skipGeneric: true,
  install: installLlamaCppSlotArchitectures,
  contributions: [modulesHubNavContribution('ondevice-engine-llamacpp', 27)],
}
