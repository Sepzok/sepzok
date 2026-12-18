import type { StudioAgentRunInput } from '../agent/runners/types.ts'
import type { AgentRunResult } from '../agent/kernel/types.ts'
import type {
  ResolveStudioHarnessInput,
  ResolveStudioHarnessResult,
  StudioHarnessPack,
  StudioHarnessSurface,
} from '../agent/harnessPacks/index.ts'

export type StudioHarnessRunOptions = StudioAgentRunInput & {
  surface: StudioHarnessSurface
  studioHarnessId?: string
  onDevice4b?: boolean
  onDeviceModelId?: string
}

export type StudioHarnessFacade = {
  resolve: (
    input: Omit<ResolveStudioHarnessInput, 'prefs' | 'extraPacks'>,
  ) => ResolveStudioHarnessResult
  list: () => StudioHarnessPack[]
  run: (options: StudioHarnessRunOptions) => Promise<AgentRunResult>
  syncCommunityBackends: () => void
}

export { STUDIO_HARNESS_FACADE_ID } from './studioHarnessIds.assembled.ts'