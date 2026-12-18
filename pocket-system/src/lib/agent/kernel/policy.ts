import type { AgentStudioMode, WorkspaceState } from '../tools/types.ts'
import type { StudioHarnessPack } from '../harnessPacks/types.ts'

export type CompactToolRef = { name: string; description?: string }

/**
 * Opt-in switches for the tool loop. Defaults are all off except required
 * prompt / hint / pack. Kernel does not pick these from a surface name.
 */
export type AgentKernelPolicy = {
  systemPrompt: string
  workHint: (workspace: WorkspaceState, outputTokenCap: number) => string
  pack: StudioHarnessPack
  /**
   * Tag stored on the workspace so tools can refuse the wrong call.
   * Kernel does not branch prompts on this value.
   */
  workspaceTag: AgentStudioMode
  /** When set, file tools use the project FS backend for this root label. */
  projectRootLabel?: string
  forceTurboEffort?: boolean
  defaultContextCharBudget?: number
  defaultHistoryRecent?: number
  forceDisableThinking?: boolean
  syncConstraintPack?: boolean
  includeGatewayTools?: boolean
  runEndCheck?: boolean
  endCheckContinueHint?: string
  resolveOnDeviceToolsPrompt?: (tools: CompactToolRef[]) => string | undefined
  /** On-device page: do not send the OpenAI tools[] schema (4B context). */
  omitOpenAiToolsOnDevice?: boolean
  /** After the reply, parse `<tool_call>` from assistant text if tool_calls is empty. */
  liftTextToolCalls?: boolean
  /** Page: prose-only with no mutation → retry once, then fail (not Q&A end). */
  retryNoToolTextOnce?: boolean
  /** On-device page n_ctx (2048 or 4096). Drives generation cap. */
  onDeviceNCtx?: number
  /** MiniCPM only: device RAM was read so n_ctx can drive the char budget. */
  onDeviceRamKnown?: boolean
  /** MiniCPM standalone HTML: higher output cap than page.data.json fill. */
  minicpmOnDevice?: boolean
  allowHeavyProjects?: boolean
  emitHostTokens?: boolean
  emitTheme?: boolean
}
