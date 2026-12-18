/** Silent LLM-round reset when context is still over budget. Not shown in UI. */

import {
  assertImageDataUrl,
  buildUserContentWithImages,
  flattenToText,
  LLM_IMAGE_MAX_COUNT,
} from '../llm/messageContent.ts'
import {
  estimateChars,
  estimateMessageBytesWithoutStringify,
  messagesJsonBytes,
  type BudgetMessage,
} from './contextBudget.ts'
import { buildCompactCheckpointContent } from './compactCheckpoint.ts'

export { estimateMessageBytesWithoutStringify, messagesJsonBytes }

export type RolloverClip = {
  goal: number
  brief: number
  last: number
  log: number
  prompt: number
  files: boolean
}

const CLIP_STEPS: RolloverClip[] = [
  { goal: 800, brief: 800, last: 400, log: 800, prompt: 800, files: true },
  { goal: 400, brief: 400, last: 200, log: 200, prompt: 400, files: true },
  { goal: 240, brief: 200, last: 0, log: 0, prompt: 240, files: true },
  { goal: 160, brief: 0, last: 0, log: 0, prompt: 160, files: false },
  { goal: 0, brief: 0, last: 0, log: 0, prompt: 120, files: false },
]

export type ContextRolloverInput = {
  system: BudgetMessage
  goal: string
  currentPrompt: string
  taskBrief?: string | null
  files: Record<string, string>
  entry?: string
  lastAssistant?: string
  toolLogTail?: string
  previewNote?: string
  /** Current-turn images; kept until a tighter cap cannot fit them. */
  images?: string[]
  /** Recent messages kept after the checkpoint. */
  tail?: BudgetMessage[]
  earlierUsers?: string[]
  filesRead?: string[]
  filesModified?: string[]
}

function clip(raw: string, max: number): string {
  const text = String(raw || '').trim()
  if (!text || max <= 0) return ''
  return text.length > max ? `${text.slice(0, max)}…` : text
}

export function firstUserText(messages: BudgetMessage[]): string {
  for (const m of messages) {
    if (m.role !== 'user') continue
    const text = flattenToText(m.content).trim()
    if (text) return text
  }
  return ''
}

export function lastAssistantText(messages: BudgetMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'assistant') continue
    const text = flattenToText(m.content).trim()
    if (text) return text
  }
  return ''
}

export function buildContextRolloverUserContent(
  input: ContextRolloverInput,
  clipMax: RolloverClip = CLIP_STEPS[0],
): string {
  const current =
    clip(input.currentPrompt, clipMax.prompt) ||
    clip(input.goal, clipMax.prompt) ||
    '请继续当前工作。'
  const earlier = [
    ...(input.earlierUsers || []),
    input.goal && input.goal.trim() !== current ? input.goal : '',
  ].filter(Boolean)
  return buildCompactCheckpointContent(
    {
      currentPrompt: current,
      earlierUsers: earlier,
      taskBrief: input.taskBrief,
      files: input.files,
      entry: input.entry,
      lastAssistant: input.lastAssistant,
      toolLogTail: input.toolLogTail,
      previewNote: input.previewNote,
      filesRead: input.filesRead,
      filesModified: input.filesModified,
    },
    {
      prompt: clipMax.prompt,
      earlier: clipMax.goal,
      brief: clipMax.brief,
      last: clipMax.last,
      log: clipMax.log,
      files: clipMax.files,
    },
  )
}

function usableImages(raw: string[] | undefined): string[] {
  const out: string[] = []
  for (const item of raw || []) {
    const url = String(item || '').trim()
    if (!url.startsWith('data:image/')) continue
    try {
      assertImageDataUrl(url)
    } catch {
      continue
    }
    out.push(url)
    if (out.length >= LLM_IMAGE_MAX_COUNT) break
  }
  return out
}

function userRolloverMessage(text: string, images: string[]): BudgetMessage {
  return {
    role: 'user',
    content: images.length ? buildUserContentWithImages(text, images) : text,
  }
}

export function buildContextRolloverMessages(
  input: ContextRolloverInput,
  clipMax?: RolloverClip,
): BudgetMessage[] {
  const tail = (input.tail || []).filter((m) => m.role !== 'system')
  return [
    input.system,
    userRolloverMessage(
      buildContextRolloverUserContent(input, clipMax),
      usableImages(input.images),
    ),
    ...tail,
  ]
}

export const MAX_PAYLOAD_SHRINKS = 3

export function payloadRetryLimits(
  step: number,
  base: { maxChars: number; maxBytes: number },
): { maxChars: number; maxBytes: number; dropImages: boolean } {
  const n = Math.max(1, Math.floor(step))
  return {
    maxChars: Math.max(1_500, Math.floor(base.maxChars / 2 ** n)),
    maxBytes: Math.max(8_000, Math.floor(base.maxBytes / 2 ** n)),
    dropImages: n >= 2,
  }
}

function dropOldestTailChunk(tail: BudgetMessage[]): BudgetMessage[] {
  if (!tail.length) return tail
  let i = 0
  while (i < tail.length && tail[i].role === 'tool') i += 1
  if (i > 0) return tail.slice(i)
  if (tail[0].role === 'assistant' && tail[0].tool_calls?.length) {
    i = 1
    while (i < tail.length && tail[i].role === 'tool') i += 1
    return tail.slice(i)
  }
  return tail.slice(1)
}

/** Keep shrinking the carry-over pack until it fits. Never fail for size. */
export function forceFitRolloverMessages(
  input: ContextRolloverInput,
  limits: {
    maxChars?: number
    maxBytes?: number
    dropImages?: boolean
  } = {},
): BudgetMessage[] {
  const maxChars =
    limits.maxChars != null && limits.maxChars > 0 ? limits.maxChars : Infinity
  const maxBytes =
    limits.maxBytes != null && limits.maxBytes > 0 ? limits.maxBytes : Infinity
  const images = limits.dropImages ? [] : usableImages(input.images)

  const fits = (msgs: BudgetMessage[]) =>
    estimateChars(msgs) <= maxChars && messagesJsonBytes(msgs) <= maxBytes

  const tryFit = (
    text: string,
    tail: BudgetMessage[],
  ): BudgetMessage[] | null => {
    for (let n = images.length; n >= 0; n--) {
      const msgs: BudgetMessage[] = [
        input.system,
        userRolloverMessage(text, images.slice(0, n)),
        ...tail,
      ]
      if (fits(msgs)) return msgs
    }
    return null
  }

  const tryClipSteps = (tail: BudgetMessage[]): BudgetMessage[] | null => {
    for (const step of CLIP_STEPS) {
      const hit = tryFit(buildContextRolloverUserContent(input, step), tail)
      if (hit) return hit
    }
    return null
  }

  let remaining = (input.tail || []).filter((m) => m.role !== 'system')
  while (true) {
    const hit = tryClipSteps(remaining)
    if (hit) return hit
    if (!remaining.length) break
    remaining = dropOldestTailChunk(remaining)
  }

  let keep = 80
  while (keep >= 16) {
    const prompt =
      clip(input.currentPrompt || input.goal, keep) || '请继续当前工作。'
    const hit = tryFit(prompt, [])
    if (hit) return hit
    keep = Math.floor(keep / 2)
  }

  return (
    tryFit('请继续当前工作。', []) || [
      input.system,
      { role: 'user', content: '请继续当前工作。' },
    ]
  )
}
