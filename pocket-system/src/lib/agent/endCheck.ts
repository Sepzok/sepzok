/**
 * Lightweight end-of-run check: did the agent stop normally, ask the user,
 * or stop incomplete? Separate short LLM call (does not touch AGENT_SYSTEM_PROMPT).
 */
import type { ApiSettings, TokenUsage } from '../../types.ts'
import { t } from '../i18n/runtime.ts'
import { withResolvedModel } from '../llm/resolveEffortModel.ts'
import { assertPointsAvailable } from '../cloud/pointsSpendGuard.ts'
import { chatCompletions } from '../chatClient.ts'
import { appTestsGateSatisfied, testsRequirePresent, testsRequireUi } from './appTestRunner.ts'
import { extractJsonObject } from './tierPreflight.ts'
import type { AgentStudioMode } from './tools.ts'
import {
  FINISH_NOW_HINT_ZH,
  PREVIEW_THEN_FINISH_HINT_ZH,
} from './kernel/loopDecide.ts'

export type EndCheckStatus = 'complete' | 'awaiting_user' | 'incomplete'

export interface EndCheckResult {
  status: EndCheckStatus
  /** Non-technical copy for the chat bubble */
  userMessage?: string
  question?: string
  options?: string[]
  /** Internal continue hint for the agent loop (never show to user) */
  hint?: string
  usage: TokenUsage | null
  /** true when LLM was skipped or failed; heuristics may still apply */
  skippedLlm?: boolean
}

export interface EndCheckInput {
  settings: ApiSettings
  signal?: AbortSignal
  userPrompt: string
  taskBrief?: string | null
  assistantText: string
  toolLogTail: string
  studioMode: AgentStudioMode
  workspaceMutated: boolean
  lastPreviewCheckOk: boolean
  lastPreviewUnsupported: boolean
  /** Workspace has tests/ui*.js or tests/unit*.js */
  hasRunnableTests?: boolean
  hasUiTests?: boolean
  hasUnitTests?: boolean
  lastRunTestsOk?: boolean
  lastRunTestsUnsupported?: boolean
  /** Last run_tests suite; partial ui|unit does not clear gate when both exist */
  lastRunTestsSuite?: 'ui' | 'unit' | 'all'
  /** When true (effort cap), never auto-continue — only classify/copy */
  effortCapped?: boolean
  requireTests?: 'never' | 'if_present' | 'always' | 'after_usable'
  /** Loop-start snapshot: already a usable app (after_usable). */
  startedUsable?: boolean
}

const END_CHECK_SYSTEM = `你是随造 Studio 收尾检查器。根据材料判断本轮 Agent 是否正常结束。
只输出一个 JSON 对象，不要其它文字：
{"status":"complete"|"awaiting_user"|"incomplete","userMessage":"给用户的短句","question":"若 status=awaiting_user 则必填","options":["可选选项"],"hint":"仅 incomplete 时给 Agent 的内部续跑指令"}

规则：
- complete：仅纯问答已答完、或模型已调用 finish；userMessage 用生活化短句、跟用户可见语言（做了什么/结论），禁止工具名、路径、token。
- awaiting_user：助手在向用户提问/要选择；question/options 必须生活化（业务说法），禁止 API/字段技术名/文件名当主文案。
- incomplete：改应用未调用 finish（即使预览已过）、未做完或未预览确认；hint 用内部指令（可提 finish/ask_user/check_preview/run_tests）；userMessage 口语如「还差一点」。
- 已改文件但未调用 finish 时，不得判 complete（预览通过也不行）。
- 已改文件但预览未通过时，不得判 complete。
- 本轮已改应用且（工作区已有 tests/*，或本轮开始已是可用应用）时，须 run_tests 通过，否则不得判 complete。空白起始页做出第一版可以不写测试。`

/** Assistant text looks like a question to the user. */
export function looksLikeUserQuestion(text: string): boolean {
  const s = text.trim()
  if (!s) return false
  if (/[？?]/.test(s)) return true
  if (/(请选择|选一个|你想|要不要|还是|哪一个|哪种)/.test(s)) return true
  return false
}

/**
 * Hard gates before/after LLM. Returns a forced status or null to keep LLM result.
 */
function testsGateBlocksComplete(
  input: Pick<
    EndCheckInput,
    | 'hasRunnableTests'
    | 'hasUiTests'
    | 'hasUnitTests'
    | 'lastRunTestsOk'
    | 'lastRunTestsUnsupported'
    | 'lastRunTestsSuite'
    | 'workspaceMutated'
    | 'studioMode'
    | 'requireTests'
    | 'startedUsable'
  >,
): boolean {
  if (input.studioMode !== 'app' || !input.workspaceMutated) return false
  const requireTests = input.requireTests ?? 'if_present'
  if (requireTests === 'never') return false
  const hasUi = Boolean(input.hasUiTests)
  const hasUnit = Boolean(input.hasUnitTests)
  const startedUsable = Boolean(input.startedUsable)
  return !appTestsGateSatisfied({
    present: { ui: hasUi, unit: hasUnit },
    lastRunTestsOk: Boolean(input.lastRunTestsOk),
    lastRunTestsUnsupported: Boolean(input.lastRunTestsUnsupported),
    lastRunTestsSuite: input.lastRunTestsSuite,
    requirePresent: testsRequirePresent(requireTests, startedUsable),
    requireUi: testsRequireUi(requireTests, startedUsable),
  })
}

export function applyEndCheckHeuristics(
  input: Pick<
    EndCheckInput,
    | 'studioMode'
    | 'workspaceMutated'
    | 'lastPreviewCheckOk'
    | 'lastPreviewUnsupported'
    | 'hasRunnableTests'
    | 'hasUiTests'
    | 'hasUnitTests'
    | 'lastRunTestsOk'
    | 'lastRunTestsUnsupported'
    | 'lastRunTestsSuite'
    | 'assistantText'
    | 'requireTests'
    | 'startedUsable'
  >,
  proposed: EndCheckStatus,
): EndCheckStatus {
  const previewOk =
    input.lastPreviewCheckOk || input.lastPreviewUnsupported
  const testsBlock = testsGateBlocksComplete(input)
  if (
    input.studioMode === 'app' &&
    input.workspaceMutated &&
    proposed === 'complete'
  ) {
    if (looksLikeUserQuestion(input.assistantText)) return 'awaiting_user'
    return 'incomplete'
  }
  if (
    proposed === 'complete' &&
    looksLikeUserQuestion(input.assistantText) &&
    !input.workspaceMutated
  ) {
    // Pure Q&A that ends with a question → treat as awaiting
    return 'awaiting_user'
  }
  if (
    proposed === 'complete' &&
    looksLikeUserQuestion(input.assistantText) &&
    input.workspaceMutated &&
    (!previewOk || testsBlock)
  ) {
    return 'awaiting_user'
  }
  return proposed
}

/** Skip end-check LLM for pure Q&A that already answered. */
export function shouldSkipEndCheck(input: {
  workspaceMutated: boolean
  hasAssistantText: boolean
  finishedViaFinishTool: boolean
  awaitingUser: boolean
  aborted?: boolean
}): boolean {
  if (input.aborted) return true
  if (input.finishedViaFinishTool) return true
  if (input.awaitingUser) return true
  if (!input.workspaceMutated && input.hasAssistantText) return true
  return false
}

function normalizeOptions(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined
  const opts = raw
    .map((o) => String(o ?? '').trim())
    .filter(Boolean)
    .slice(0, 6)
  return opts.length ? opts : undefined
}

function parseEndCheckJson(raw: unknown): EndCheckResult | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const status = o.status
  if (status !== 'complete' && status !== 'awaiting_user' && status !== 'incomplete') {
    return null
  }
  return {
    status,
    userMessage:
      typeof o.userMessage === 'string' ? o.userMessage.trim() : undefined,
    question: typeof o.question === 'string' ? o.question.trim() : undefined,
    options: normalizeOptions(o.options),
    hint: typeof o.hint === 'string' ? o.hint.trim() : undefined,
    usage: null,
  }
}

export const APP_INCOMPLETE_HINT = PREVIEW_THEN_FINISH_HINT_ZH

export const APP_FINISH_NOW_HINT = FINISH_NOW_HINT_ZH

export function incompleteHint(
  _studioMode: AgentStudioMode,
  previewOk = false,
  testsBlock = false,
): string {
  if (previewOk && !testsBlock) return APP_FINISH_NOW_HINT
  return APP_INCOMPLETE_HINT
}

export async function runEndCheck(
  input: EndCheckInput,
): Promise<EndCheckResult> {
  const previewOk =
    input.lastPreviewCheckOk || input.lastPreviewUnsupported

  // Heuristic-only fast path: mutated app + a question is never complete
  if (
    input.studioMode === 'app' &&
    input.workspaceMutated &&
    looksLikeUserQuestion(input.assistantText)
  ) {
    return {
      status: 'awaiting_user',
      question: input.assistantText.slice(0, 200),
      userMessage: t('studio.endCheck.awaitingFallback'),
      skippedLlm: true,
      usage: null,
    }
  }

  if (
    input.studioMode === 'app' &&
    input.workspaceMutated &&
    !looksLikeUserQuestion(input.assistantText)
  ) {
    const testsBlock = testsGateBlocksComplete(input)
    return {
      status: 'incomplete',
      hint: incompleteHint('app', previewOk, testsBlock),
      userMessage: t('studio.endCheck.incompleteFallback'),
      skippedLlm: true,
      usage: null,
    }
  }

  try {
    assertPointsAvailable({ surface: 'create' })
    const response = await chatCompletions({
      usageSource: { kind: 'studio' },
      settings: withResolvedModel(input.settings, 'turbo'),
      signal: input.signal,
      maxTokens: 128,
      thinking: 'disabled',
      toolChoice: 'none',
      capability: 'text',
      messages: [
        { role: 'system', content: END_CHECK_SYSTEM },
        {
          role: 'user',
          content: `用户需求：
${input.userPrompt.trim().slice(0, 800)}

任务计划：
${(input.taskBrief || '（无）').trim().slice(0, 600)}

助手最后说明：
${input.assistantText.trim().slice(0, 800) || '（无）'}

最近工具：
${input.toolLogTail.trim().slice(0, 800) || '（无）'}

模式：${input.studioMode}；已改文件：${input.workspaceMutated ? '是' : '否'}；预览通过：${previewOk ? '是' : '否'}；额度触顶：${input.effortCapped ? '是' : '否'}`,
        },
      ],
    })
    const parsed = parseEndCheckJson(
      extractJsonObject(response.message.content || ''),
    )
    let status: EndCheckStatus = parsed?.status || 'incomplete'
    status = applyEndCheckHeuristics(input, status)

    let question = parsed?.question
    let options = parsed?.options
    let userMessage = parsed?.userMessage
    let hint = parsed?.hint

    if (status === 'awaiting_user' && !question) {
      question =
        input.assistantText.trim().slice(0, 200) ||
        t('studio.endCheck.defaultQuestion')
    }
    if (status === 'incomplete') {
      const testsBlock = testsGateBlocksComplete(input)
      const expected = incompleteHint(input.studioMode, previewOk, testsBlock)
      if (!hint || (previewOk && !testsBlock && hint !== APP_FINISH_NOW_HINT)) {
        hint = expected
      }
    }
    if (status === 'complete' && !userMessage) {
      userMessage = t('studio.endCheck.completeFallback')
    }
    if (status === 'incomplete' && !userMessage) {
      userMessage = t('studio.endCheck.incompleteFallback')
    }

    return {
      status,
      userMessage,
      question,
      options,
      hint,
      usage: response.usage,
      skippedLlm: false,
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    // Fail-open but keep hard gates
    const forced = applyEndCheckHeuristics(input, 'complete')
    if (forced === 'complete') {
      return {
        status: 'complete',
        userMessage: undefined,
        skippedLlm: true,
        usage: null,
      }
    }
    if (forced === 'awaiting_user') {
      return {
        status: 'awaiting_user',
        question:
          input.assistantText.trim().slice(0, 200) ||
          t('studio.endCheck.defaultQuestion'),
        userMessage: t('studio.endCheck.awaitingFallback'),
        skippedLlm: true,
        usage: null,
      }
    }
    return {
      status: 'incomplete',
      userMessage: t('studio.endCheck.incompleteFallback'),
      hint: incompleteHint(
        input.studioMode,
        previewOk,
        testsGateBlocksComplete(input),
      ),
      skippedLlm: true,
      usage: null,
    }
  }
}
