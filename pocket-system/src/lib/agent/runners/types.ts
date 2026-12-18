import type {
  ApiSettings,
  AppFileMap,
  ChatMessage,
  TokenUsage,
} from '../../../types'
import type { AgentEvent, AgentRunResult } from '../kernel/types.ts'
import type { LiveAnswer } from '../askResume.ts'
import type { AgentEffortTier } from '../effortTier.ts'
import type { StudioHarnessPack } from '../harnessPacks/types.ts'
import type { AgentStudioMode, WorkspaceMeta } from '../tools/types.ts'

export type StudioAgentRunInput = {
  settings: ApiSettings
  userPrompt: string
  history: ChatMessage[]
  files: AppFileMap
  meta: WorkspaceMeta
  signal?: AbortSignal
  onEvent?: (event: AgentEvent) => void
  pullLiveAnswers?: () => LiveAnswer[]
  effortTier?: AgentEffortTier
  initialUsage?: TokenUsage | null
  currentAppId?: string
  /** Harness session id for the event sidecar. */
  sessionId?: string
  attachments?: ChatMessage['attachments']
  harnessPack?: StudioHarnessPack
  studioMode?: AgentStudioMode
  /** After native start: host should drop unopened file bodies. */
  onWorkingSetReleased?: (slim: Record<string, string>) => void
}

export type { AgentRunResult }
