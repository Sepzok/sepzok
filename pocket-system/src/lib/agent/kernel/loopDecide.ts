/**
 * Shared Studio loop decisions. TypeScript and Kotlin interpreters must call
 * these (or the Kotlin port) — do not re-implement the no-tool / after-tool
 * branches in each runtime.
 */
import {
  isMinicpm2bPackId,
  isMinicpmFamilyPackId,
} from '../harnessPacks/types.ts'
import {
  resolveNoToolCallsOutcome,
  resolvePageNoToolCallsOutcome,
} from '../loopOutcome.ts'

export const MAX_LENGTH_CONTINUES = 8

export const LENGTH_CONTINUE_HINT_ZH = '上一轮回复被截断了，请从断开处继续。'
export const LENGTH_CONTINUE_HINT_EN =
  'The previous reply was cut off. Continue from the cutoff.'

export const FINISH_NOW_HINT_ZH =
  '预览已通过。请立刻调用 finish，summary 写给非技术用户：做了什么、怎么用。不要教用户点按钮。不要再改文件，不要 ask_user。'
export const FINISH_NOW_HINT_EN =
  'Preview passed. Call finish now; summary is for a non-technical user: what you did and how to use it. Do not tell them to tap a button. Do not edit files. Do not ask_user.'

export const PREVIEW_THEN_FINISH_HINT_ZH =
  '任务尚未完成。写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。若需用户选择请 ask_user。'
export const PREVIEW_THEN_FINISH_HINT_EN =
  'The task is not done. After writing files, check_preview. Tick items done or skipped with skipReason. Finish is blocked while items are still todo/doing. Use ask_user when the user must choose.'

export const PAGE_RETRY_HINT_ZH =
  '上一轮没有工具调用。不要写方案或贴 HTML。请继续调用工具。改页面用 write_file。'
export const PAGE_RETRY_HINT_EN =
  'The previous turn had no tool calls. Do not write a plan or paste HTML. Keep calling tools. Edit the page with write_file.'

export const VOXEL_ISLAND_HINT_ZH =
  '还是空白起始世界。请 write_file 写出 current() 后改地形并 lookAt 的 overlay（index.html / main.js），或 world.pvox，再 check_preview → finish。不要只留 HUD。不要空口收尾。不要写 Three.js。'
export const VOXEL_ISLAND_HINT_EN =
  'This is still the empty starter world. write_file overlay that current() then builds the terrain and lookAt, or world.pvox, then check_preview → finish. Do not ship HUD-only. Do not finish in prose. Do not write Three.js.'

export const MINICPM2B_PAGE_RETRY_HINT_ZH =
  '上一轮没有收下完整页面。请用围栏贴齐 index.html / styles.css / main.js（外链的样式和脚本必须一起贴）。'
export const MINICPM2B_PAGE_RETRY_HINT_EN =
  'The previous reply did not include a complete page. Paste fenced index.html / styles.css / main.js (linked CSS and JS must be in the same reply).'

export const SUITE_MAX_LENGTH_CONTINUES = 2

export type SuiteChatAfterReplyInput = {
  locale: LoopDecideLocale
  salvaged: boolean
  emptyStarter: boolean
  truncated: boolean
  lengthContinues: number
}

export type SuiteChatAfterReply =
  | { action: 'preview_and_finish' }
  | { action: 'length_continue'; hint: string }
  | { action: 'done_incomplete' }

export function decideSuiteChatAfterReply(
  input: SuiteChatAfterReplyInput,
): SuiteChatAfterReply {
  if (input.salvaged && !input.emptyStarter) {
    return { action: 'preview_and_finish' }
  }
  if (
    input.truncated &&
    input.lengthContinues < SUITE_MAX_LENGTH_CONTINUES
  ) {
    return { action: 'length_continue', hint: lengthContinueHint(input.locale) }
  }
  return { action: 'done_incomplete' }
}

export function suiteChatIncompleteSummary(
  locale: LoopDecideLocale,
  emptyStarter: boolean,
): string {
  if (emptyStarter) {
    return locale === 'en'
      ? 'Still the blank starter page.'
      : '还是空白起始页。'
  }
  return locale === 'en'
    ? 'Could not take a complete page from the reply.'
    : '没有从回复里收下完整页面。'
}

export type LoopDecideLocale = 'zh-CN' | 'en'

export type LoopDecision =
  | { action: 'length_continue'; hint: string }
  | { action: 'page_retry'; hint: string }
  | { action: 'nudge_finish'; hint: string }
  | { action: 'force_finish'; hint: string }
  | { action: 'awaiting_user'; question: string }
  | {
      action: 'done'
      endReason: 'finished' | 'incomplete' | 'effort_cap'
      summaryKind: 'assistant' | 'replied' | 'incomplete' | 'effort_cap'
    }
  | {
      action: 'error'
      kind: 'no_answer_no_edit' | 'no_answer_no_files' | 'page_need_tool'
    }
  | { action: 'continue' }

export type NoToolCallsInput = {
  locale: LoopDecideLocale
  workspaceTag: string
  mutated: boolean
  hasFiles: boolean
  hasAssistantText: boolean
  assistantText: string
  finishReason: string
  lengthContinues: number
  finishNudged: boolean
  retryNoToolTextOnce: boolean
  pageRetried: boolean
  awaiting: boolean
  finished: boolean
  previewOk: boolean
  /** finish() would accept now (same gates as execFinish). */
  finishReady: boolean
  skipNudge: boolean
  packId?: string
  /** Voxel pack still on the empty starter world — finish() would reject. */
  emptyVoxelIsland?: boolean
}

export type AfterToolsInput = {
  awaiting: boolean
  finished: boolean
  atMaxTurns: boolean
  /** Usable unconfirmed plan on an empty starter — wait, do not loop. */
  waitingConfirm?: boolean
}

export function looksLikeUserQuestion(text: string): boolean {
  const s = text.trim()
  if (!s) return false
  if (/[？?]/.test(s)) return true
  if (/(请选择|选一个|你想|要不要|还是|哪一个|哪种)/.test(s)) return true
  return false
}

export function canNudgeFinish(input: {
  mutated: boolean
  workspaceTag: string
  awaiting: boolean
  finished: boolean
}): boolean {
  if (!input.mutated || input.finished || input.awaiting) return false
  return input.workspaceTag === 'app' || input.workspaceTag === 'light-app'
}

export function finishNudgeHint(
  locale: LoopDecideLocale,
  previewOk: boolean,
): string {
  const english = locale === 'en'
  if (previewOk) return english ? FINISH_NOW_HINT_EN : FINISH_NOW_HINT_ZH
  return english ? PREVIEW_THEN_FINISH_HINT_EN : PREVIEW_THEN_FINISH_HINT_ZH
}

export function lengthContinueHint(locale: LoopDecideLocale): string {
  return locale === 'en' ? LENGTH_CONTINUE_HINT_EN : LENGTH_CONTINUE_HINT_ZH
}

export function pageRetryHint(
  locale: LoopDecideLocale,
  packId?: string,
): string {
  if (isMinicpm2bPackId(packId)) {
    return locale === 'en'
      ? MINICPM2B_PAGE_RETRY_HINT_EN
      : MINICPM2B_PAGE_RETRY_HINT_ZH
  }
  return locale === 'en' ? PAGE_RETRY_HINT_EN : PAGE_RETRY_HINT_ZH
}

export function deriveRetryNoToolTextOnce(input: {
  packId: string
  workspace: string
  domain: string
}): boolean {
  if (isMinicpm2bPackId(input.packId)) return false
  return isMinicpmFamilyPackId(input.packId)
}

/** Default when pack JSON omits runEndCheck. Matches official runners. */
export function deriveRunEndCheck(input: {
  packId: string
  workspace: string
  domain: string
}): boolean {
  if (isMinicpmFamilyPackId(input.packId)) return false
  return true
}

export function skipNudgeForLoop(
  skipEndCheck: boolean,
  runEndCheck: boolean,
): boolean {
  return skipEndCheck || !runEndCheck
}

export function decideNoToolCalls(input: NoToolCallsInput): LoopDecision {
  if (
    input.finishReason === 'length' &&
    input.lengthContinues < MAX_LENGTH_CONTINUES
  ) {
    return { action: 'length_continue', hint: lengthContinueHint(input.locale) }
  }

  if (input.retryNoToolTextOnce) {
    const page = resolvePageNoToolCallsOutcome({
      workspaceMutated: input.mutated,
      hasAssistantText: input.hasAssistantText,
      retried: input.pageRetried,
    })
    if (page === 'retry') {
      return { action: 'page_retry', hint: pageRetryHint(input.locale, input.packId) }
    }
    if (page === 'error_noop') {
      return { action: 'error', kind: 'page_need_tool' }
    }
    if (page === 'error_empty') {
      return { action: 'error', kind: 'no_answer_no_files' }
    }
  }

  if (input.emptyVoxelIsland && !input.finished && !input.awaiting) {
    if (!input.finishNudged) {
      return {
        action: 'nudge_finish',
        hint:
          input.locale === 'en' ? VOXEL_ISLAND_HINT_EN : VOXEL_ISLAND_HINT_ZH,
      }
    }
    return { action: 'done', endReason: 'incomplete', summaryKind: 'incomplete' }
  }

  const canNudge =
    !input.skipNudge &&
    canNudgeFinish({
      mutated: input.mutated,
      workspaceTag: input.workspaceTag,
      awaiting: input.awaiting,
      finished: input.finished,
    })
  const prose = input.assistantText.trim()
  if (canNudge && looksLikeUserQuestion(prose)) {
    return { action: 'awaiting_user', question: prose }
  }
  if (canNudge && !input.finishNudged) {
    if (input.finishReady) {
      return {
        action: 'force_finish',
        hint: finishNudgeHint(input.locale, true),
      }
    }
    return {
      action: 'nudge_finish',
      hint: finishNudgeHint(input.locale, false),
    }
  }
  if (canNudge && input.finishNudged) {
    if (input.finishReady) {
      return { action: 'done', endReason: 'finished', summaryKind: 'assistant' }
    }
    return { action: 'done', endReason: 'incomplete', summaryKind: 'incomplete' }
  }

  if (input.mutated || input.hasAssistantText) {
    return { action: 'done', endReason: 'finished', summaryKind: 'assistant' }
  }

  const outcome = resolveNoToolCallsOutcome({
    workspaceMutated: input.mutated,
    hasFiles: input.hasFiles,
    hasAssistantText: input.hasAssistantText,
  })
  if (outcome === 'error_noop') {
    return { action: 'error', kind: 'no_answer_no_edit' }
  }
  return { action: 'error', kind: 'no_answer_no_files' }
}

export function decideAfterTools(input: AfterToolsInput): LoopDecision {
  if (input.awaiting) {
    return { action: 'awaiting_user', question: '' }
  }
  if (input.finished) {
    return { action: 'done', endReason: 'finished', summaryKind: 'assistant' }
  }
  if (input.waitingConfirm) {
    return { action: 'done', endReason: 'finished', summaryKind: 'assistant' }
  }
  if (input.atMaxTurns) {
    return { action: 'done', endReason: 'effort_cap', summaryKind: 'effort_cap' }
  }
  return { action: 'continue' }
}
