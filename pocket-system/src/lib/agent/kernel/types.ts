import type { AppFileMap, AppIcon, AppQuickAction, TokenUsage } from '../../../types'
import type { WorkspaceState } from '../tools/types.ts'

export type AgentEndReason =
  | 'finished'
  | 'awaiting_user'
  | 'effort_cap'
  | 'incomplete'

export interface AgentEvent {
  type:
    | 'text'
    | 'thinking'
    | 'status'
    | 'usage'
    | 'tool_start'
    | 'tool_end'
    | 'turn'
    | 'done'
    | 'needs_input'
    | 'live_ask'
    | 'error'
    | 'llm_live'
    | 'need_file'
    | 'studio_heap_compact'
  /** llm_live: thinking vs assistant text */
  liveKind?: 'thinking' | 'text'
  text?: string
  /** finish follow-ups; only on type=done after endReason finished */
  nextSteps?: string[]
  toolName?: string
  toolArgs?: string
  toolResult?: string
  isError?: boolean
  turn?: number
  /** Dirty workspace files from this tool only — never the full tree. */
  files?: AppFileMap
  /** Paths removed by delete_file; merge with `files`, do not replace the tree. */
  deletedPaths?: string[]
  /** Paths whose bodies changed; bodies stay on disk / the hot map. */
  dirtyPaths?: string[]
  path?: string
  used?: number
  max?: number
  avail?: number
  trimLevel?: number
  released?: string[]
  hotCopies?: number
  runId?: string
  appId?: string
  reason?: string
  gate?: 'run_start' | 'before_llm' | 'after_tool' | 'after_encode' | 'compact' | 'trim'
  javaUsedMB?: number
  javaMaxMB?: number
  pssMB?: number
  availMB?: number
  v8UsedMB?: number
  v8LimitMB?: number
  hotFileCount?: number
  hotFileChars?: number
  histChars?: number
  histFileArgChars?: number
  histSlimArgChars?: number
  encodeUtf8Bytes?: number
  previewLive?: number
  entry?: string
  name?: string
  /** Workspace icon after tool; null means cleared */
  icon?: AppIcon | null
  /** Set on check_preview tool_end: last smoke check passed */
  previewCheckOk?: boolean
  hostTokens?: Record<string, string>
  colorScheme?: 'light' | 'dark'
  themeColor?: string
  usage?: TokenUsage
  /** Persist task brief after update_task_brief */
  taskBrief?: string | null
  /** Persist user-facing create plan after update_create_plan */
  createPlan?: import('../../studio/createPlan.ts').CreatePlan | null
  /** Persist callable actions after set_meta({ quickActions }) */
  quickActions?: AppQuickAction[] | null
  /** Persist after set_meta({ packageKey, packageVersion, ports }) */
  packageKey?: string | null
  packageVersion?: string | null
  ports?: import('../../../types.ts').PocketApp['ports'] | null
  /** needs_input: structured question */
  question?: string
  options?: string[]
  purpose?: 'feedback' | 'choice' | 'plan'
  rows?: import('../askRows.ts').AskTableRow[]
  optionActions?: string[]
  /** Native loop sequence; used to skip already-applied catch-up events. */
  seq?: number
}

export interface AgentRunResult {
  workspace: WorkspaceState
  assistantSummary: string
  toolLog: string[]
  /** 本次运行累计 usage；已估费 */
  usage: TokenUsage | null
  /** Actual text-tier model for this run (after effort resolve) */
  model?: string
  /** Provider id for the resolved model */
  providerId?: string
  endReason: AgentEndReason
}
