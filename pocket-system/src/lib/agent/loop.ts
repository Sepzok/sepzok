import { runAppAgent } from './runners/app.ts'
import type { StudioAgentRunInput } from './runners/types.ts'
import type { AgentRunResult } from './kernel/types.ts'

export { historyToLlm } from './history.ts'
export { resolveNoToolCallsOutcome } from './loopOutcome.ts'
export type { AgentEffortTier } from './effortTier.ts'
export type {
  AgentEndReason,
  AgentEvent,
  AgentRunResult,
} from './kernel/types.ts'

/** Light-app runner. Page packs throw. Prefer `runAppAgent` at new call sites. */
export async function runPocketAgent(
  options: StudioAgentRunInput,
): Promise<AgentRunResult> {
  return runAppAgent(options)
}

export { runAppAgent }
