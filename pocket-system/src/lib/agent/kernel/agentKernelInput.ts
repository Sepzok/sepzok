import type {
  ApiSettings,
  AppFileMap,
  ChatMessage,
  TokenUsage,
} from '../../../types'
import type { AgentEffortTier } from '../effortTier.ts'
import type { LiveAnswer } from '../askResume.ts'
import type { WorkspaceMeta } from '../tools/types.ts'
import type { agentChatCompletions } from '../../chatClient.ts'
import type { AgentEvent } from './types.ts'
import type { AgentKernelPolicy } from './policy.ts'

export type AgentKernelInput = {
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
  attachments?: ChatMessage['attachments']
  policy: AgentKernelPolicy
  /** Harness session id for the event sidecar. */
  sessionId?: string
  /** Test hook: replace cloud/BYOK HTTP. Production omits this. */
  chatCompletions?: typeof agentChatCompletions
}