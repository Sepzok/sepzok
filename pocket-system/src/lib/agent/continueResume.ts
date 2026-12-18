import { isRepairTranscriptMessage } from '../diagnostics/repairTranscriptKind.ts'
import { isIdeaHistorySkipLabel } from '../studio/createImIdeaHistory.ts'

/** Agent-level resume after an incomplete / aborted Studio run. */

export type ContinueReason = 'incomplete' | 'effort_cap' | 'aborted' | 'error'

export type PendingContinue = {
  reason: ContinueReason
  lastUserPrompt?: string
  lastAssistant?: string
  taskBrief?: string | null
  stoppedAt: number
}

const BARE_CONTINUE =
  /^(继续|接着(做|改|来)?|往下做|resume|continue)([。.!！…]*)$/i

/** User picked a prior idea; not a new spec. */
const SHORT_TASK_CONFIRM =
  /^(就用这个|就这个|用这个|就它|就按这个|好的就这个)([。.!！…]*)$/

const USELESS_ASSISTANT =
  /点数已用完|额度已用完|quota_exceeded|HTTP 402|官方 AI 点数|官方 AI 额度|已停止 Agent|^已停止。/

const CONTINUE_PREFIX =
  /^(继续|接着(做|改|来)?|往下做|resume|continue)(?![a-zA-Z])/i

export function continueHintKey(reason: ContinueReason): string {
  return `studio.continue.hint.${reason}`
}

/** Offer the continue chip after an incomplete, capped, aborted, or error stop. */
export function shouldOfferContinueBar(reason?: ContinueReason | null): boolean {
  return (
    reason === 'incomplete' ||
    reason === 'effort_cap' ||
    reason === 'aborted' ||
    reason === 'error'
  )
}

export function isBareContinue(text: string): boolean {
  return BARE_CONTINUE.test(text.trim())
}

export function isShortTaskConfirmation(text: string): boolean {
  return SHORT_TASK_CONFIRM.test(text.trim())
}

/** Skip quota / stop hints so resume still sees what the model last said. */
export function lastUsefulAssistantText(
  messages: Array<{ role: string; content?: string; kind?: string }>,
): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'assistant') continue
    if (
      m.kind === 'hint' ||
      m.kind === 'tool' ||
      m.kind === 'thinking' ||
      m.kind === 'status'
    ) {
      continue
    }
    const text = (m.content || '').trim()
    if (!text || USELESS_ASSISTANT.test(text)) continue
    if (text.startsWith('【继续未完成的任务】')) continue
    return text.slice(0, 400)
  }
  return ''
}

/** True when the user is asking to resume the prior unfinished run. */
export function isContinueIntent(text: string): boolean {
  const a = text.trim()
  if (!a) return false
  if (isBareContinue(a)) return true
  return CONTINUE_PREFIX.test(a) && a.length <= 80
}

export function stripContinuePrefix(text: string): string {
  return text
    .trim()
    .replace(/^(继续|接着(做|改|来)?|往下做|resume|continue)[，,。.\s]*/i, '')
    .trim()
}

function isContextOnlyUserTurn(m: {
  kind?: string
  choiceSource?: string
  content: string
  detail?: string
}): boolean {
  if (
    m.kind === 'choice' &&
    (m.choiceSource === 'prefs' ||
      m.choiceSource === 'category' ||
      m.choiceSource === 'capability' ||
      m.choiceSource === 'scope')
  ) {
    return true
  }
  if (m.kind === 'prefs' || m.kind === 'category') return true
  return isIdeaHistorySkipLabel(m.content)
}

export function findLastUserTaskPrompt(
  messages: Array<{
    role: string
    content: string
    kind?: string
    choiceSource?: string
    detail?: string
  }>,
): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'user') continue
    const text = (m.content || '').trim()
    if (!text || isBareContinue(text)) continue
    if (isRepairTranscriptMessage(m)) continue
    if (isContextOnlyUserTurn({ ...m, content: text })) continue
    if (text.startsWith('【更早的用户要求')) continue
    if (
      text.startsWith('【对话摘要】') ||
      text.startsWith('【压缩检查点】') ||
      text.startsWith('【继续未完成的任务】')
    ) {
      continue
    }
    return text.slice(0, 800)
  }
  return ''
}

export function collectEarlierUserTaskPrompts(
  messages: Array<{
    role: string
    content: string
    kind?: string
    choiceSource?: string
    detail?: string
  }>,
  current: string,
  lineMax = 2_000,
): string[] {
  const latest = current.trim()
  const cap = Number.isFinite(lineMax) ? Math.max(40, Math.floor(lineMax)) : 2_000
  const seen = new Set<string>()
  const out: string[] = []
  for (const m of messages) {
    if (m.role !== 'user') continue
    const text = (m.content || '').trim()
    if (!text || isBareContinue(text) || text === latest) continue
    if (isContextOnlyUserTurn({ ...m, content: text })) continue
    if (
      text.startsWith('【更早的用户要求') ||
      text.startsWith('【对话摘要】') ||
      text.startsWith('【压缩检查点】')
    ) {
      continue
    }
    if (text.startsWith('【继续未完成的任务】')) continue
    const line = text.replace(/\s+/g, ' ').slice(0, cap)
    if (!line || seen.has(line)) continue
    seen.add(line)
    out.push(line)
  }
  return out
}

export type ContinueMessageRow = {
  role: string
  content?: string
  kind?: string
  detail?: string
}

export function synthesizePendingContinue(input: {
  pending?: PendingContinue | null
  messages: ContinueMessageRow[]
  leaseLastUserPrompt?: string
  taskBrief?: string | null
  now?: number
}): PendingContinue {
  if (input.pending) return input.pending
  const rows = input.messages.map((m) => ({
    role: m.role,
    content: m.content || '',
    kind: m.kind,
    detail: m.detail,
  }))
  return {
    reason: 'aborted',
    lastUserPrompt:
      findLastUserTaskPrompt(rows) ||
      input.leaseLastUserPrompt?.trim() ||
      undefined,
    lastAssistant: lastUsefulAssistantText(rows) || '',
    taskBrief: input.taskBrief ?? null,
    stoppedAt: input.now ?? Date.now(),
  }
}

export function resolveContinueUserPrompt(
  userContent: string,
  prior: PendingContinue | null | undefined,
  messages: Array<{ role: string; content: string }>,
): string {
  const display = userContent.trim()
  if (isContinueIntent(display)) {
    return (
      findLastUserTaskPrompt(messages) ||
      prior?.lastUserPrompt?.trim() ||
      display
    ).slice(0, 800)
  }
  return display.slice(0, 800)
}

export type ContinueResumeExtras = {
  currentPrompt?: string
  earlierPrompts?: string[]
  messages?: Array<{ role: string; content: string }>
}

/**
 * Resume prompt for Studio: continue the prior unfinished task
 * (not a brand-new request). Shown to the model only.
 */
export function buildContinueResumePrompt(
  pending: PendingContinue,
  extraUserText?: string,
  extras?: ContinueResumeExtras,
): string {
  const extra = (extraUserText || '').trim()
  const note =
    extra && !isBareContinue(extra) ? stripContinuePrefix(extra) : ''
  const reasonLine =
    pending.reason === 'aborted'
      ? '上一轮被中断（切走、停止或进程被回收）。'
      : pending.reason === 'error'
        ? '上一轮因错误中断。'
        : pending.reason === 'effort_cap'
          ? '上一轮因力度/轮次上限先停。'
          : '上一轮未完成（未 finish 或预览未通过）。'

  const fromMessages = extras?.messages
    ? findLastUserTaskPrompt(extras.messages)
    : ''
  const rawCurrent =
    (extras?.currentPrompt || fromMessages || pending.lastUserPrompt || '').trim() ||
    '（见上方对话里最近一条用户需求）'
  const earlierFromPending =
    pending.lastUserPrompt &&
    pending.lastUserPrompt.trim() &&
    pending.lastUserPrompt.trim() !== rawCurrent
      ? [pending.lastUserPrompt.trim()]
      : []
  const earlier = (
    extras?.earlierPrompts ||
    (extras?.messages
      ? collectEarlierUserTaskPrompts(extras.messages, rawCurrent)
      : earlierFromPending)
  ).filter((line) => line && line !== rawCurrent)
  const current =
    isShortTaskConfirmation(rawCurrent) && earlier.length
      ? `${rawCurrent}（采纳：${earlier[earlier.length - 1]}）`
      : rawCurrent
  const brief = (pending.taskBrief || '（无）').trim().slice(0, 600)
  const last = (pending.lastAssistant || '（无）').trim().slice(0, 400)

  return `【继续未完成的任务】
${reasonLine}
当前需求：
${current}
${earlier.length ? `\n更早要求（若与后面冲突，以当前需求为准）：\n${earlier.map((l) => `- ${l}`).join('\n')}\n` : ''}
任务计划：
${brief}

上一轮说明：
${last}
${note ? `\n用户补充：\n${note}\n` : ''}
请接着上一轮继续修改，不要当作全新需求，不要从零重做。写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。预览由宿主勾。用户点「就这样」由宿主结束本轮。要改直接再说。需要再问用户时用 ask_user。`
}
