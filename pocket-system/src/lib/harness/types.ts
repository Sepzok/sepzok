import type { TokenUsage } from '../../types'
import type {
  InspectorMessage,
  SessionDiagnostics,
} from '../llm/sessionDiagnostics'

/** Studio or ai-chat light-app session source. */
export type HarnessSessionSource = 'studio' | 'ai-chat'

/** Who may discover / receive a harness rule. */
export type HarnessRuleAudience = 'studio' | 'ai-chat' | 'shared'

/** Cross-task kind assigned at distill / groom. Missing = unclassified. */
export type HarnessRuleCategory = 'skill' | 'preference' | 'constraint'

export const HARNESS_RULE_CATEGORIES: readonly HarnessRuleCategory[] = [
  'skill',
  'preference',
  'constraint',
]

/** Legal category only; missing / illegal → undefined (do not default). */
export function parseRuleCategory(value: unknown): HarnessRuleCategory | undefined {
  if (
    value === 'skill' ||
    value === 'preference' ||
    value === 'constraint'
  ) {
    return value
  }
  return undefined
}

export type HarnessSessionStatus = 'completed' | 'archived'

/** Compact transcript row stored for evolution (not full Studio UI kinds). */
export interface HarnessSessionMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
  kind?: string
}

export interface HarnessChatSession {
  id: string
  source: HarnessSessionSource
  appId: string
  title: string
  messages: HarnessSessionMessage[]
  status: HarnessSessionStatus
  createdAt: number
  updatedAt: number
  completedAt?: number
  archivedAt?: number
  /**
   * Messages already fed to evolution: exclusive end index.
   * Pending = messages.slice(analyzedThrough)
   */
  analyzedThrough: number
  /** Cumulative usage copied from Studio / host at complete or archive */
  usage?: TokenUsage
  /** Last model id recorded for this session */
  model?: string
  /** Distinct model ids used across runs (first-seen order) */
  models?: string[]
  /** Last provider id recorded for this session */
  providerId?: string
  /** Stop reason + collected errors for Session details */
  diagnostics?: SessionDiagnostics
  /** Full-grade transcript for Session details (evolution still uses `messages`) */
  inspectorMessages?: InspectorMessage[]
  /** Uncapped Studio ChatMessage[] for backup / Session details. */
  transcript?: unknown[]
}

export interface HarnessRule {
  id: string
  title: string
  body: string
  enabled: boolean
  /** studio / ai-chat only, or shared across both. */
  audience?: HarnessRuleAudience
  /** skill / preference / constraint; omit = unclassified. */
  category?: HarnessRuleCategory
  sourceSessionIds: string[]
  /** App that produced the session distilled into this rule (when known). */
  sourceAppId?: string
  createdAt: number
  updatedAt: number
}

/** Pointer on PocketApp for the active Studio transcript. */
export interface PocketAppHarnessSession {
  id: string
  analyzedThrough: number
}

export type HarnessRuleProposalAction = 'add' | 'skip' | 'merge'

export interface HarnessRuleProposal {
  action: HarnessRuleProposalAction
  title: string
  body: string
  /** When action=merge, id of existing rule to update */
  mergeRuleId?: string
  category?: HarnessRuleCategory
}

/** Whole-table groom. Evolve still uses add|skip|merge only. */
export type GroomProposalAction = 'update' | 'merge' | 'drop'

export interface GroomProposal {
  action: GroomProposalAction
  /** Existing rule id. merge: absorbed id (deleted). */
  id: string
  title?: string
  body?: string
  category?: HarnessRuleCategory
  /** merge: id of the kept rule */
  mergeRuleId?: string
}
