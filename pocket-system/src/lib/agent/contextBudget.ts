/** Agent 单轮上下文预算与 tool 结果压缩 */

import { flattenToText } from '../llm/messageContent.ts'

export const READ_FILE_MAX_CHARS = 12_000
/** 默认硬预算（标准档）；调用方可按档传入更高/更低 */
export const CONTEXT_CHAR_BUDGET = 350_000
export const CONTEXT_SOFT_RATIO = 0.85
/** 超过此阈值先做轻量压缩（老化旧 read），不必等顶满 */
export const CONTEXT_SOFT_CHAR_BUDGET = Math.floor(
  CONTEXT_CHAR_BUDGET * CONTEXT_SOFT_RATIO,
)
export const KEEP_RECENT_READS = 3
/** 截断较早 tool 结果时保留的最近条数 */
export const KEEP_RECENT_TOOL_RESULTS = 8
/** 截断后的单条 tool 结果上限 */
export const AGED_TOOL_RESULT_MAX_CHARS = 1_200
/** 仍超预算时至少保留的最近工具轮次数 */
export const KEEP_RECENT_TOOL_TURNS = 3

export type BudgetMessage =
  | {
      role: 'system' | 'user' | 'assistant'
      content: string | null | import('../llm/messageContent.ts').ContentPart[]
      tool_calls?: Array<{
        id: string
        type: 'function'
        function: { name: string; arguments: string }
      }>
      reasoning_content?: string
    }
  | {
      role: 'tool'
      tool_call_id: string
      content: string | import('../llm/messageContent.ts').ContentPart[]
    }

export type EnsureContextBudgetOptions = {
  budget?: number
  softBudget?: number
  /** 为 true 时跳过软压缩（滞回：软压后直到回落 softFloor 前不再软压） */
  skipSoft?: boolean
  /**
   * 保留兼容：trim 不再按此开关删用户消息。
   * 用户话一律留下；只压助手闲聊与工具结果。
   */
  protectPinnedUser?: boolean
}

function contentChars(content: BudgetMessage['content']): number {
  if (content == null) return 0
  if (typeof content === 'string') return content.length
  if (!Array.isArray(content)) return 0
  let n = 0
  for (const p of content) {
    if (!p || typeof p !== 'object') continue
    if (p.type === 'text' && typeof p.text === 'string') n += p.text.length
    else if (p.type === 'image_url') {
      const url = p.image_url?.url
      n += typeof url === 'string' ? Math.min(url.length, 8_000) : 64
    }
  }
  return n
}

function messageChars(m: BudgetMessage): number {
  let n = contentChars(m.content)
  if (m.role === 'assistant') {
    if (typeof m.reasoning_content === 'string') n += m.reasoning_content.length
    if (m.tool_calls) {
      for (const tc of m.tool_calls) {
        n += (tc.function?.name || '').length + (tc.function?.arguments || '').length
      }
    }
  }
  return n
}

export function estimateChars(messages: BudgetMessage[]): number {
  return messages.reduce((sum, m) => sum + messageChars(m), 0)
}

/**
 * Walk message text/image URLs without JSON.stringify.
 * Installed WebView V8 is ~256MB; stringify of a multi-MB thread OOMs.
 */
export function estimateMessageBytesWithoutStringify(
  messages: BudgetMessage[],
): number {
  let n = 0
  for (const m of messages) {
    n += (m.role?.length ?? 0) + 24
    const content = m.content
    if (typeof content === 'string') n += content.length
    else if (Array.isArray(content)) {
      for (const p of content) {
        if (!p || typeof p !== 'object') continue
        if (p.type === 'text' && typeof p.text === 'string') n += p.text.length
        else if (p.type === 'image_url') {
          const url = p.image_url?.url
          if (typeof url === 'string') n += url.length
        }
      }
    }
    if (m.role === 'assistant' && m.tool_calls) {
      for (const tc of m.tool_calls) {
        n +=
          (tc.id?.length ?? 0) +
          (tc.function?.name || '').length +
          (tc.function?.arguments || '').length
      }
    }
    if (m.role === 'tool') n += String(m.tool_call_id || '').length
  }
  return Math.ceil(n * 1.2)
}

export function messagesJsonBytes(messages: BudgetMessage[]): number {
  return estimateMessageBytesWithoutStringify(messages)
}

/** 从历史 assistant.tool_calls 建立 tool_call_id → name */
export function buildToolCallNameMap(messages: BudgetMessage[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const m of messages) {
    if (m.role !== 'assistant' || !m.tool_calls) continue
    for (const tc of m.tool_calls) {
      if (tc.id && tc.function?.name) {
        map.set(tc.id, tc.function.name)
      }
    }
  }
  return map
}

function summarizeAgedRead(content: string): string {
  const header = content.split('\n').find((l) => l.startsWith('// 文件 ')) || ''
  const pathMatch = header.match(/\/\/ 文件\s+(\S+)/)
  const path = pathMatch?.[1] || '未知文件'
  const linesMatch = header.match(/共\s+(\d+)\s+行/)
  const bytesMatch = header.match(/(\d+)\s*字符/)
  const parts = [`[已读 ${path}`]
  if (linesMatch) parts.push(`· ${linesMatch[1]}行`)
  if (bytesMatch) parts.push(`· ${bytesMatch[1]}字符`)
  parts.push('· 全文已压缩 · 需要时用 read_file offset 重读]')
  return parts.join(' ')
}

function summarizeAgedTool(name: string | undefined, content: string): string {
  const tool = name || 'tool'
  const n = content.length
  const head = content.slice(0, 160).replace(/\s+/g, ' ').trim()
  return `[已压缩 ${tool} 结果 · 原 ${n} 字符 · 需要时重新调用该工具] ${head}${n > 160 ? '…' : ''}`
}

/**
 * 老化较早的 read_file tool 结果，保留最近 KEEP_RECENT_READS 次全文。
 * 不修改其它 tool 结果。
 */
export function compactToolMessages(
  messages: BudgetMessage[],
  options?: { keepRecentReads?: number },
): BudgetMessage[] {
  const keep = options?.keepRecentReads ?? KEEP_RECENT_READS
  const nameMap = buildToolCallNameMap(messages)

  const readToolIndexes: number[] = []
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    if (m.role !== 'tool') continue
    if (nameMap.get(m.tool_call_id) === 'read_file') {
      readToolIndexes.push(i)
    }
  }

  if (readToolIndexes.length <= keep) {
    return messages
  }

  const keepSet = new Set(readToolIndexes.slice(-keep))
  let changed = false
  const out = messages.map((m, i) => {
    if (m.role !== 'tool' || keepSet.has(i)) return m
    if (nameMap.get(m.tool_call_id) !== 'read_file') return m
    const text = flattenToText(m.content)
    if (text.startsWith('[已读 ')) return m
    changed = true
    return { ...m, content: summarizeAgedRead(text) }
  })
  return changed ? out : messages
}

/**
 * 截断较早的大块 tool 结果（含 grep / platform example 等），保留最近若干条全文。
 */
export function truncateAgedToolResults(
  messages: BudgetMessage[],
  options?: { keepRecent?: number; maxChars?: number },
): BudgetMessage[] {
  const keep = options?.keepRecent ?? KEEP_RECENT_TOOL_RESULTS
  const maxChars = options?.maxChars ?? AGED_TOOL_RESULT_MAX_CHARS
  const nameMap = buildToolCallNameMap(messages)

  const toolIndexes: number[] = []
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === 'tool') toolIndexes.push(i)
  }
  if (toolIndexes.length <= keep) return messages

  const keepSet = new Set(toolIndexes.slice(-keep))
  let changed = false
  const out = messages.map((m, i) => {
    if (m.role !== 'tool' || keepSet.has(i)) return m
    const text = flattenToText(m.content)
    if (text.startsWith('[已读 ') || text.startsWith('[已压缩 ')) return m
    if (text.length <= maxChars) return m
    changed = true
    const name = nameMap.get(m.tool_call_id)
    return { ...m, content: summarizeAgedTool(name, text) }
  })
  return changed ? out : messages
}

/** assistant(tool_calls) 起始下标列表 */
export function findToolTurnStarts(messages: BudgetMessage[]): number[] {
  const starts: number[] = []
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]
    if (m.role === 'assistant' && m.tool_calls?.length) {
      starts.push(i)
    }
  }
  return starts
}

/**
 * 成对删除最早的工具轮次（assistant.tool_calls + 紧随的 tool 消息），
 * 直到字符数 ≤ budget 或仅剩 keepRecentTurns 轮。
 */
export function dropOldestToolTurns(
  messages: BudgetMessage[],
  options?: { keepRecentTurns?: number; budget?: number },
): BudgetMessage[] {
  const keep = options?.keepRecentTurns ?? KEEP_RECENT_TOOL_TURNS
  const budget = options?.budget ?? CONTEXT_CHAR_BUDGET
  let current = messages

  while (estimateChars(current) > budget) {
    const starts = findToolTurnStarts(current)
    if (starts.length <= keep) break

    const dropAt = starts[0]
    let end = dropAt + 1
    while (end < current.length && current[end].role === 'tool') end++
    // 不要顺带删紧跟的 user（现场回答 / 续写补充）

    current = [...current.slice(0, dropAt), ...current.slice(end)]
  }

  return current
}

/**
 * 删除 system 之后、首个工具轮次之前的较早助手闲聊。
 * 不删除任何 user（含中间补充）。protectPinnedUser 保留兼容，不再决定删不删用户。
 */
export function trimEarlyChatMessages(
  messages: BudgetMessage[],
  options?: { budget?: number; protectPinnedUser?: boolean },
): BudgetMessage[] {
  const budget = options?.budget ?? CONTEXT_CHAR_BUDGET
  void options?.protectPinnedUser
  let current = messages

  while (estimateChars(current) > budget) {
    const firstToolTurn = current.findIndex(
      (m) => m.role === 'assistant' && Boolean(m.tool_calls?.length),
    )
    const protectedTailStart =
      firstToolTurn === -1 ? current.length - 1 : firstToolTurn
    if (protectedTailStart <= 2) break

    let dropAt = -1
    for (let i = 1; i < protectedTailStart; i++) {
      const candidate = current[i]
      if (candidate.role === 'user') continue
      if (candidate.role === 'tool') break
      if (candidate.role === 'assistant' && candidate.tool_calls?.length) break
      dropAt = i
      break
    }
    if (dropAt < 0) break

    current = [...current.slice(0, dropAt), ...current.slice(dropAt + 1)]
  }

  return current
}

function applyIfHelps(
  messages: BudgetMessage[],
  step: (m: BudgetMessage[]) => BudgetMessage[],
): { messages: BudgetMessage[]; helped: boolean } {
  const before = estimateChars(messages)
  const next = step(messages)
  const after = estimateChars(next)
  if (after < before) {
    return { messages: next, helped: true }
  }
  return { messages, helped: false }
}

export function ensureContextBudget(
  messages: BudgetMessage[],
  options?: EnsureContextBudgetOptions,
): {
  messages: BudgetMessage[]
  compacted: boolean
  /** 仅触发软阈值轻量压缩（未进入硬压缩阶段） */
  softOnly: boolean
  chars: number
  overBudget: boolean
} {
  const hard = options?.budget ?? CONTEXT_CHAR_BUDGET
  const soft =
    options?.softBudget ?? Math.floor(hard * CONTEXT_SOFT_RATIO)
  const protectPinned = options?.protectPinnedUser !== false
  let chars = estimateChars(messages)
  if (chars <= soft) {
    return {
      messages,
      compacted: false,
      softOnly: false,
      chars,
      overBudget: false,
    }
  }

  let current = messages
  let compacted = false

  // Soft: age older read_file results while still under hard budget.
  if (!options?.skipSoft) {
    const result = applyIfHelps(current, (m) =>
      compactToolMessages(m, { keepRecentReads: KEEP_RECENT_READS }),
    )
    if (result.helped) {
      current = result.messages
      compacted = true
      chars = estimateChars(current)
    }
  }

  if (chars <= hard) {
    return {
      messages: current,
      compacted,
      softOnly: compacted,
      chars,
      overBudget: false,
    }
  }

  const hardStages: Array<(m: BudgetMessage[]) => BudgetMessage[]> = [
    (m) => compactToolMessages(m, { keepRecentReads: 0 }),
    (m) =>
      truncateAgedToolResults(m, {
        keepRecent: KEEP_RECENT_TOOL_RESULTS,
        maxChars: AGED_TOOL_RESULT_MAX_CHARS,
      }),
    (m) =>
      dropOldestToolTurns(m, {
        keepRecentTurns: KEEP_RECENT_TOOL_TURNS,
        budget: hard,
      }),
    (m) =>
      trimEarlyChatMessages(m, {
        budget: hard,
        protectPinnedUser: protectPinned,
      }),
    (m) =>
      truncateAgedToolResults(m, {
        keepRecent: 2,
        maxChars: 400,
      }),
    (m) =>
      dropOldestToolTurns(m, {
        keepRecentTurns: 2,
        budget: hard,
      }),
  ]

  let hardHelped = false
  for (const stage of hardStages) {
    const result = applyIfHelps(current, stage)
    if (result.helped) {
      current = result.messages
      compacted = true
      hardHelped = true
      chars = estimateChars(current)
      if (chars <= hard) {
        return {
          messages: current,
          compacted,
          softOnly: false,
          chars,
          overBudget: false,
        }
      }
    }
  }

  chars = estimateChars(current)
  return {
    messages: current,
    compacted,
    softOnly: compacted && !hardHelped,
    chars,
    overBudget: chars > hard,
  }
}

/**
 * Shrink messages until the walked JSON-size estimate fits maxBytes.
 * Never JSON.stringify / TextEncoder.encode the whole thread (WebView OOM).
 */
export function fitContextToByteBudget(
  messages: BudgetMessage[],
  maxBytes: number,
): {
  messages: BudgetMessage[]
  compacted: boolean
  chars: number
  overBudget: boolean
} {
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : 0
  let current = messages
  let compacted = false
  let jsonBytes = messagesJsonBytes(current)
  if (jsonBytes <= limit) {
    return {
      messages: current,
      compacted: false,
      chars: estimateChars(current),
      overBudget: false,
    }
  }

  let budget = Math.max(8_000, Math.min(estimateChars(current), Math.floor(limit * 0.5)))
  for (let i = 0; i < 12; i++) {
    const result = ensureContextBudget(current, {
      budget,
      softBudget: Math.floor(budget * CONTEXT_SOFT_RATIO),
      protectPinnedUser: true,
    })
    current = result.messages
    compacted = compacted || result.compacted
    jsonBytes = messagesJsonBytes(current)
    if (jsonBytes <= limit) {
      return {
        messages: current,
        compacted: true,
        chars: result.chars,
        overBudget: false,
      }
    }
    budget = Math.max(1_500, Math.floor(budget * 0.6))
  }

  return {
    messages: current,
    compacted: true,
    chars: estimateChars(current),
    overBudget: messagesJsonBytes(current) > limit,
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`
  return `${(bytes / 1024).toFixed(bytes < 10_240 ? 1 : 0)}KB`
}

export function workspaceFileSummary(files: Record<string, string>): string {
  const paths = Object.keys(files).sort()
  if (!paths.length) return '(空)'
  return paths
    .map((p) => {
      const bytes = files[p]?.length ?? 0
      return `${p}(${formatFileSize(bytes)})`
    })
    .join(', ')
}
