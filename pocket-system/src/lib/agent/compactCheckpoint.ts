/** Conversation-summary fold: keep prefix, one summary layer, recent tail. */

import { flattenToText } from '../llm/messageContent.ts'
import {
  CONTEXT_CHAR_BUDGET,
  ensureContextBudget,
  estimateChars,
  findToolTurnStarts,
  workspaceFileSummary,
  type BudgetMessage,
  type EnsureContextBudgetOptions,
} from './contextBudget.ts'

function lastAssistantIn(messages: BudgetMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'assistant') continue
    const text = flattenToText(m.content).trim()
    if (text) return text
  }
  return ''
}

export const CONVERSATION_SUMMARY_HEAD = '【对话摘要】'
export const LEGACY_CHECKPOINT_HEAD = '【压缩检查点】'
/** @deprecated use CONVERSATION_SUMMARY_HEAD; kept so old callers still compile */
export const COMPACT_CHECKPOINT_HEAD = CONVERSATION_SUMMARY_HEAD
export const SUMMARY_NOT_NEW_TASK =
  '以下是更早对话的摘要，不是新的用户要求。不要从零重做。不要从零重读下列已列文件，除非要改那一处。'
export const MAX_CHECKPOINT_REBUILDS = 2
export const USEFUL_REDUCTION_RATIO = 0.1
export const GROWTH_RESUME_RATIO = 0.2
export const CONTEXT_FOLD_RATIO = 0.9
export const HEADROOM_RATIO = 0.45
export const KEEP_RECENT_CHAR_RATIO = 0.22
export const MIN_KEEP_TOOL_TURNS = 2
export const SUMMARY_CHAR_CAP = 4_000

export type CompactCheckpointFields = {
  currentPrompt: string
  earlierUsers?: string[]
  taskBrief?: string | null
  files?: Record<string, string>
  entry?: string
  lastAssistant?: string
  toolLogTail?: string
  previewNote?: string
  filesRead?: string[]
  filesModified?: string[]
  priorSummary?: string
}

export type CompactIfNeededOptions = EnsureContextBudgetOptions & {
  keepRecentChars?: number
  /** Ignored for the fold cap; kept so older callers still type-check. */
  checkpointRebuilds?: number
  skipRebuild?: boolean
  summaryText?: string
  fields?: CompactCheckpointFields
  blocked?: boolean
  blockedConversationChars?: number
  foldedThisTurn?: boolean
  /** Override CONTEXT_FOLD_RATIO (MiniCPM pressure compact only). */
  foldRatio?: number
  /** Skip occupancy fold; still fold when already over the hard budget. */
  skipPressureFold?: boolean
}

export type CompactIfNeededResult = {
  messages: BudgetMessage[]
  compacted: boolean
  softOnly: boolean
  chars: number
  overBudget: boolean
  rebuilt: boolean
  blocked: boolean
  blockedConversationChars: number
}

export type ContextLayers = {
  prefix: number
  summary: number
  conversation: number
}

export function keepRecentCharsFor(hardBudget: number): number {
  const hard = hardBudget > 0 ? hardBudget : CONTEXT_CHAR_BUDGET
  return Math.max(64, Math.floor(hard * KEEP_RECENT_CHAR_RATIO))
}

export function isConversationSummary(content: unknown): boolean {
  const text =
    typeof content === 'string' || Array.isArray(content)
      ? flattenToText(content)
      : String(content ?? '')
  const trimmed = text.trim()
  return (
    trimmed.startsWith(CONVERSATION_SUMMARY_HEAD) ||
    trimmed.startsWith(LEGACY_CHECKPOINT_HEAD)
  )
}

export const isCompactCheckpoint = isConversationSummary

export function measureContextLayers(messages: BudgetMessage[]): ContextLayers {
  if (!messages.length) return { prefix: 0, summary: 0, conversation: 0 }
  let i = 0
  let prefix = 0
  if (messages[0].role === 'system') {
    prefix = estimateChars([messages[0]])
    i = 1
  }
  let summary = 0
  if (i < messages.length && isConversationSummary(messages[i].content)) {
    summary = estimateChars([messages[i]])
    i += 1
  }
  const conversation = i < messages.length ? estimateChars(messages.slice(i)) : 0
  return { prefix, summary, conversation }
}

export function compressibleBudget(hard: number, prefix: number): number {
  return Math.max(1, hard - prefix)
}

export function shouldFoldConversation(
  layers: ContextLayers,
  hard: number,
  foldRatio: number = CONTEXT_FOLD_RATIO,
): boolean {
  const budget = compressibleBudget(hard, layers.prefix)
  const ratio =
    Number.isFinite(foldRatio) && foldRatio > 0 ? foldRatio : CONTEXT_FOLD_RATIO
  return (layers.summary + layers.conversation) / budget >= ratio
}

export function foldHeadroomCap(hard: number, prefix: number): number {
  const keep = keepRecentCharsFor(hard)
  if (prefix > hard * HEADROOM_RATIO) {
    return prefix + SUMMARY_CHAR_CAP + keep
  }
  return Math.floor(hard * HEADROOM_RATIO)
}

export function summaryCharCapFor(hard: number, prefix: number): number {
  const keep = keepRecentCharsFor(hard)
  const cap = foldHeadroomCap(hard, prefix)
  return Math.max(16, Math.min(SUMMARY_CHAR_CAP, cap - prefix - keep))
}

export function keepRecentCharsForHeadroom(
  hard: number,
  prefix: number,
): number {
  const keep = keepRecentCharsFor(hard)
  const cap = foldHeadroomCap(hard, prefix)
  const summaryCap = summaryCharCapFor(hard, prefix)
  return Math.max(64, Math.min(keep, Math.max(64, cap - prefix - summaryCap)))
}

function clip(raw: string, max: number): string {
  const text = String(raw || '').trim()
  if (!text || max <= 0) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function uniqueLines(items: string[] | undefined, max = 12): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of items || []) {
    const line = clip(raw.replace(/\s+/g, ' '), 80)
    if (!line || seen.has(line)) continue
    seen.add(line)
    out.push(line)
    if (out.length >= max) break
  }
  return out
}

export function collectUserTexts(messages: BudgetMessage[]): string[] {
  const out: string[] = []
  for (const m of messages) {
    if (m.role !== 'user') continue
    const text = flattenToText(m.content).trim()
    if (!text || isConversationSummary(text)) continue
    if (text.startsWith('【更早的用户要求')) continue
    out.push(text)
  }
  return out
}

export function collectReadAndWritePaths(messages: BudgetMessage[]): {
  read: string[]
  modified: string[]
} {
  const read: string[] = []
  const modified: string[] = []
  for (const m of messages) {
    if (m.role === 'assistant' && m.tool_calls) {
      for (const tc of m.tool_calls) {
        const name = tc.function?.name || ''
        const args = tc.function?.arguments || ''
        const pathMatch = args.match(/"path"\s*:\s*"([^"]+)"/)
        const path = pathMatch?.[1]
        if (!path) continue
        if (name === 'read_file' || name === 'grep_file') read.push(path)
        if (
          name === 'write_file' ||
          name === 'edit_file' ||
          name === 'delete_file'
        ) {
          modified.push(path)
        }
      }
    }
    if (m.role === 'tool') {
      const text = flattenToText(m.content)
      const aged = text.match(/^\[已读\s+(\S+)/)
      if (aged?.[1]) read.push(aged[1])
    }
  }
  return { read: uniqueLines(read), modified: uniqueLines(modified) }
}

function stripSummaryHeading(text: string): string {
  return text
    .replace(/^(【对话摘要】|【压缩检查点】)\s*/, '')
    .trim()
}

export function normalizeSummaryText(text: string, cap = SUMMARY_CHAR_CAP): string {
  let body = text.trim()
  if (!body) return `${CONVERSATION_SUMMARY_HEAD}${SUMMARY_NOT_NEW_TASK}`
  if (body.startsWith(LEGACY_CHECKPOINT_HEAD)) {
    body = CONVERSATION_SUMMARY_HEAD + body.slice(LEGACY_CHECKPOINT_HEAD.length)
  } else if (!body.startsWith(CONVERSATION_SUMMARY_HEAD)) {
    body = `${CONVERSATION_SUMMARY_HEAD}\n${body}`
  }
  if (body.length > cap) return `${body.slice(0, Math.max(0, cap - 1))}…`
  return body
}

type SummaryClip = {
  prompt: number
  earlier: number
  brief: number
  last: number
  log: number
  files: boolean
  prior: number
  preview: number
}

const SUMMARY_CLIP_STEPS: SummaryClip[] = [
  {
    prompt: 800,
    earlier: 80,
    brief: 800,
    last: 400,
    log: 800,
    files: true,
    prior: 800,
    preview: 200,
  },
  {
    prompt: 800,
    earlier: 80,
    brief: 400,
    last: 200,
    log: 0,
    files: false,
    prior: 0,
    preview: 0,
  },
  {
    prompt: 800,
    earlier: 0,
    brief: 200,
    last: 120,
    log: 0,
    files: false,
    prior: 0,
    preview: 0,
  },
  {
    prompt: 400,
    earlier: 0,
    brief: 0,
    last: 0,
    log: 0,
    files: false,
    prior: 0,
    preview: 0,
  },
  {
    prompt: 160,
    earlier: 0,
    brief: 0,
    last: 0,
    log: 0,
    files: false,
    prior: 0,
    preview: 0,
  },
]

function renderCheckpoint(
  input: CompactCheckpointFields,
  clipMax: SummaryClip,
): string {
  const current =
    clip(input.currentPrompt, clipMax.prompt) || '请继续当前工作。'
  const earlier = uniqueLines(input.earlierUsers, 8)
    .map((line) => `- ${clip(line, clipMax.earlier)}`)
    .filter((line) => clipMax.earlier > 0 && !line.includes(current.slice(0, 40)))
    .join('\n')
  const brief = clip(input.taskBrief || '', clipMax.brief)
  const last = clip(input.lastAssistant || '', clipMax.last)
  const log = clip(input.toolLogTail || '', clipMax.log)
  const prior = clip(stripSummaryHeading(input.priorSummary || ''), clipMax.prior)
  const read = uniqueLines(input.filesRead).join(', ')
  const modified = uniqueLines(input.filesModified).join(', ')
  const files =
    clipMax.files && input.files ? workspaceFileSummary(input.files) : ''
  const entry = (input.entry || '').trim() || 'index.html'
  const preview = clip(input.previewNote || '', clipMax.preview)

  const parts = [
    `${CONVERSATION_SUMMARY_HEAD}${SUMMARY_NOT_NEW_TASK}`,
    `当前需求：\n${current}`,
    earlier
      ? `更早要求（若与后面冲突，以当前需求为准）：\n${earlier}`
      : '',
    brief ? `任务计划：\n${brief}` : '',
    prior ? `先前摘要：\n${prior}` : '',
    read ? `已读文件：${read}` : '',
    modified ? `已改文件：${modified}` : '',
    files ? `工作区：入口 ${entry}；文件 ${files}` : '',
    last ? `最近进展：\n${last}` : '',
    log ? `最近工具：\n${log}` : '',
    preview ? `预览/测试：\n${preview}` : '',
    '写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。预览由宿主勾。用户点「就这样」由宿主结束本轮。',
  ]
  return parts.filter(Boolean).join('\n\n')
}

export function buildCompactCheckpointContent(
  input: CompactCheckpointFields,
  clipMax: {
    prompt?: number
    earlier?: number
    brief?: number
    last?: number
    log?: number
    files?: boolean
    cap?: number
  } = {},
): string {
  const cap = clipMax.cap ?? SUMMARY_CHAR_CAP
  const explicit: SummaryClip = {
    prompt: clipMax.prompt ?? 800,
    earlier: clipMax.earlier ?? 80,
    brief: clipMax.brief ?? 800,
    last: clipMax.last ?? 400,
    log: clipMax.log ?? 800,
    files: clipMax.files !== false,
    prior: 800,
    preview: clipMax.last ? 200 : 0,
  }
  const steps =
    clipMax.prompt != null ||
    clipMax.earlier != null ||
    clipMax.brief != null ||
    clipMax.last != null ||
    clipMax.log != null ||
    clipMax.files != null
      ? [explicit, ...SUMMARY_CLIP_STEPS.slice(1)]
      : SUMMARY_CLIP_STEPS
  let text = renderCheckpoint(input, steps[0])
  for (const step of steps) {
    text = renderCheckpoint(input, step)
    if (text.length <= cap) return text
  }
  return text.length > cap ? `${text.slice(0, Math.max(0, cap - 1))}…` : text
}

/** First kept index, or -1 when there is no useful range to cut. */
export function findCutIndex(
  messages: BudgetMessage[],
  options?: { keepRecentChars?: number; minToolTurns?: number },
): number {
  const start = messages[0]?.role === 'system' ? 1 : 0
  if (messages.length <= start + 1) return -1
  const keepChars =
    options?.keepRecentChars ?? keepRecentCharsFor(CONTEXT_CHAR_BUDGET)
  const minTurns = options?.minToolTurns ?? MIN_KEEP_TOOL_TURNS
  const toolStarts = findToolTurnStarts(messages)
  const minIndexByTurns =
    minTurns > 0 && toolStarts.length >= minTurns
      ? toolStarts[toolStarts.length - minTurns]
      : start

  const snapToValid = (index: number): number => {
    let cut = index
    while (cut > start && messages[cut].role === 'tool') cut -= 1
    if (messages[cut].role === 'tool') return -1
    return cut
  }

  let acc = 0
  for (let i = messages.length - 1; i >= start; i--) {
    acc += estimateChars([messages[i]])
    const cut = snapToValid(i)
    if (cut < 0 || cut <= start) continue
    const enoughChars = acc >= keepChars
    const enoughTurns =
      toolStarts.length < minTurns || cut <= minIndexByTurns
    if (enoughChars && enoughTurns) return cut
  }
  return -1
}

function priorSummaryFrom(span: BudgetMessage[]): string {
  for (const m of span) {
    if (isConversationSummary(m.content)) return flattenToText(m.content)
  }
  return ''
}

export function countConversationSummaries(messages: BudgetMessage[]): number {
  return messages.filter((m) => isConversationSummary(m.content)).length
}

export function rebuildWithCheckpoint(
  messages: BudgetMessage[],
  fields: CompactCheckpointFields,
  options?: {
    keepRecentChars?: number
    summaryText?: string
    summaryCap?: number
    minToolTurns?: number
  },
): { messages: BudgetMessage[]; cut: number } | null {
  const cut = findCutIndex(messages, {
    keepRecentChars: options?.keepRecentChars,
    minToolTurns: options?.minToolTurns,
  })
  if (cut < 0) return null
  const system = messages.find((m) => m.role === 'system')
  if (!system) return null
  const bodyStart = messages[0]?.role === 'system' ? 1 : 0
  const span = messages.slice(bodyStart, cut)
  const tail = messages.slice(cut).filter((m) => !isConversationSummary(m.content))
  const paths = collectReadAndWritePaths(span)
  const earlier = [
    ...(fields.earlierUsers || []),
    ...collectUserTexts(span),
  ]
  const cap = options?.summaryCap ?? SUMMARY_CHAR_CAP
  const prior = fields.priorSummary || priorSummaryFrom(span)
  const text = options?.summaryText?.trim()
    ? normalizeSummaryText(options.summaryText, cap)
    : buildCompactCheckpointContent(
        {
          ...fields,
          earlierUsers: earlier,
          filesRead: [...(fields.filesRead || []), ...paths.read],
          filesModified: [...(fields.filesModified || []), ...paths.modified],
          lastAssistant: fields.lastAssistant || lastAssistantIn(span),
          priorSummary: prior,
        },
        { cap },
      )
  return {
    cut,
    messages: [system, { role: 'user', content: text }, ...tail],
  }
}

export function compactIfNeeded(
  messages: BudgetMessage[],
  options?: CompactIfNeededOptions,
): CompactIfNeededResult {
  const hard = options?.budget ?? CONTEXT_CHAR_BUDGET
  const pruned = ensureContextBudget(messages, options)
  const layers = measureContextLayers(pruned.messages)
  const conv = layers.conversation
  const blockedAt = options?.blockedConversationChars ?? 0
  const occupancyFold =
    !options?.skipPressureFold &&
    shouldFoldConversation(layers, hard, options?.foldRatio)
  const shouldFold = occupancyFold || pruned.overBudget

  const idle = (
    extra: Partial<CompactIfNeededResult> = {},
  ): CompactIfNeededResult => ({
    ...pruned,
    rebuilt: false,
    blocked: false,
    blockedConversationChars: 0,
    ...extra,
  })

  if (options?.skipRebuild) {
    return idle()
  }
  if (options?.foldedThisTurn) {
    return idle({
      blocked: Boolean(options.blocked),
      blockedConversationChars: options.blocked ? blockedAt || conv : 0,
    })
  }
  if (
    options?.blocked &&
    conv < Math.ceil(blockedAt * (1 + GROWTH_RESUME_RATIO))
  ) {
    return idle({
      blocked: true,
      blockedConversationChars: blockedAt || conv,
    })
  }
  if (!shouldFold) {
    return idle()
  }

  const summaryCap = summaryCharCapFor(hard, layers.prefix)
  const fields = options?.fields || { currentPrompt: '请继续当前工作。' }
  let keep =
    options?.keepRecentChars ??
    keepRecentCharsForHeadroom(hard, layers.prefix)
  let minTurns = MIN_KEEP_TOOL_TURNS
  let rebuilt = rebuildWithCheckpoint(pruned.messages, fields, {
    keepRecentChars: keep,
    summaryText: options?.summaryText,
    summaryCap,
    minToolTurns: minTurns,
  })
  const headroom = foldHeadroomCap(hard, layers.prefix)
  while (
    rebuilt &&
    estimateChars(rebuilt.messages) > headroom &&
    (keep > 64 || minTurns > 0)
  ) {
    keep = Math.max(64, Math.floor(keep * 0.5))
    minTurns = Math.max(0, minTurns - 1)
    const tighter = rebuildWithCheckpoint(pruned.messages, fields, {
      keepRecentChars: keep,
      summaryText: options?.summaryText,
      summaryCap,
      minToolTurns: minTurns,
    })
    if (!tighter) break
    rebuilt = tighter
  }
  if (!rebuilt) {
    return idle({
      blocked: true,
      blockedConversationChars: conv,
    })
  }
  const after = estimateChars(rebuilt.messages)
  const before = pruned.chars
  if (after > before * (1 - USEFUL_REDUCTION_RATIO)) {
    return idle({
      blocked: true,
      blockedConversationChars: conv,
    })
  }
  return {
    messages: rebuilt.messages,
    compacted: true,
    softOnly: false,
    chars: after,
    overBudget: after > hard,
    rebuilt: true,
    blocked: false,
    blockedConversationChars: 0,
  }
}

export function serializeMessagesForSummary(messages: BudgetMessage[]): string {
  return messages
    .map((m) => {
      if (m.role === 'assistant' && m.tool_calls?.length) {
        const calls = m.tool_calls
          .map((tc) => `${tc.function.name}(${tc.function.arguments})`)
          .join('; ')
        return `[Assistant tool calls]: ${calls}`
      }
      if (m.role === 'tool') {
        const body = flattenToText(m.content)
        const clipped = body.length > 2000 ? `${body.slice(0, 2000)}…` : body
        return `[Tool result]: ${clipped}`
      }
      const label =
        m.role === 'user' ? 'User' : m.role === 'system' ? 'System' : 'Assistant'
      return `[${label}]: ${flattenToText(m.content)}`
    })
    .join('\n')
}
