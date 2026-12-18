export const STUDIO_LOOP_FIXTURE_FORMAT = 'sepzap-studio-loop-fixture' as const

export type StudioLoopFixtureLlmTurn = {
  content: string
  tool_calls: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
  finish_reason: string
}

export type StudioLoopFixtureHintKind =
  | 'length_continue'
  | 'nudge_finish'
  | 'page_retry'

export type StudioLoopFixtureExpect = {
  endReason: 'finished' | 'awaiting_user' | 'effort_cap' | 'incomplete'
  turns: number
  systemSurvivesTrim: boolean
  toolCallShape: boolean
  wrotePath?: string
  files?: Record<string, string>
  userHintKind?: StudioLoopFixtureHintKind
  /** Last LLM call must be finish-only + tool_choice=required */
  forceFinishTools?: boolean
  messageContains?: string
  errorKind?: 'page_need_tool' | 'no_answer_no_edit' | 'no_answer_no_files'
}

export type StudioLoopFixtureCase = {
  id: string
  tier: 'turbo' | 'standard'
  maxTurns: number
  contextCharBudget: number
  userPrompt: string
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  files: Record<string, string>
  tools: string[]
  llm: StudioLoopFixtureLlmTurn[]
  skipEndCheck?: boolean
  runEndCheck?: boolean
  retryNoToolTextOnce?: boolean
  workspaceTag?: 'app' | 'page' | 'skin' | 'scene'
  packId?: string
  pullLive?: string[]
  resumeUserPrompt?: string
  resumeLlm?: StudioLoopFixtureLlmTurn[]
  expect: StudioLoopFixtureExpect
  expectResume?: Pick<StudioLoopFixtureExpect, 'endReason' | 'turns'>
}

export type StudioLoopFixtureFile = {
  format: typeof STUDIO_LOOP_FIXTURE_FORMAT
  version: number
  systemPrompt: string
  cases: StudioLoopFixtureCase[]
}

export function fixtureSkipEndCheck(cse: StudioLoopFixtureCase): boolean {
  return cse.skipEndCheck !== false
}

export function fixtureRunEndCheck(cse: StudioLoopFixtureCase): boolean {
  return cse.runEndCheck === true
}

export function assertToolCallShape(raw: unknown): boolean {
  if (!Array.isArray(raw) || raw.length === 0) return false
  return raw.every((item) => {
    if (!item || typeof item !== 'object') return false
    const row = item as {
      id?: unknown
      type?: unknown
      function?: { name?: unknown; arguments?: unknown }
    }
    return (
      typeof row.id === 'string' &&
      row.id.length > 0 &&
      row.type === 'function' &&
      typeof row.function?.name === 'string' &&
      row.function.name.length > 0 &&
      typeof row.function.arguments === 'string'
    )
  })
}
