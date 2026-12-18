import { resolveLlmLocal, watchDeclaredFiber } from '../../../../src/lib/capability/hostPluginState.ts'
import type { HostUnitRegistration } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import type { HostPlugin } from '../../../../src/lib/capability/hostPluginTypes.ts'
import { HOST_SPACES } from '../../../../src/lib/capability/hostSpaces.ts'
import { registerLlmChatWiredBackend } from '../../../../src/lib/capability/llmTransportBackends.generated.ts'

registerLlmChatWiredBackend(HOST_SPACES.llmLocal, 'llm-local')

export const unitContributes = {
  fiberId: 'sepzok-llm',
  llmForm: 'local',
}

export const hostPlugin: HostPlugin = {
  resolveState: resolveLlmLocal,
  id: 'llm-local',
  kind: 'llm-provider',
  space: HOST_SPACES.llmLocal,
  provides: [HOST_SPACES.llmLocal],
  requires: [],
  layer: 'L1',
  titleKey: 'settings.hostPlugin.llmLocal.title',
  summaryKey: 'settings.hostPlugin.llmLocal.summary',
  readFiberState: (input) => watchDeclaredFiber(resolveLlmLocal, { id: 'llm-local', kind: 'llm-provider', fiberId: 'sepzok-llm' })(input),
}

export const hostRegistration: HostUnitRegistration = { skipGeneric: true }
