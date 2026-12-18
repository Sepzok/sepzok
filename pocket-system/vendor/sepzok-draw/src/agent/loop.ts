import { exportPngDataUrl, exportPreviewDataUrl } from '../doc/export.ts'
import { snapshotForAgent } from '../doc/ops.ts'
import { sampleReference } from '../doc/sample.ts'
import type { DrawDoc } from '../doc/types.ts'
import {
  chatCompletions,
  loadLlm,
  type DrawChatFn,
  type DrawChatMessage,
  type LlmSettings,
} from './llm.ts'
import { applyLocalSteps, planLocal } from './planner.ts'
import { DRAW_SYSTEM_PROMPT } from './systemPrompt.ts'
import { TOOL_DEFS, executeOp } from './tools.ts'

export type AgentEvent = { kind: 'user' | 'assistant' | 'tool' | 'error' | 'continue'; text: string }
export type AgentHistoryTurn = { role: 'user' | 'assistant'; text: string }
export type AgentMode = 'local' | 'llm' | 'auto'

export const CONTINUE_TEXT = '这轮先到这。点「继续」接着做。'
export const TOOL_ROUNDS = 48

export function resumeUserText(original: string): string {
  const text = original.trim()
  if (!text) return '接着做完。'
  if (text.startsWith('接着做完')) return text
  return `接着做完。原需求：${text}`
}
export type AgentReference = {
  rgba: Uint8ClampedArray
  width: number
  height: number
  dataUrl?: string
}

const HISTORY_TURNS = 8

export async function runAgent(opts: {
  text: string
  doc: DrawDoc
  settings?: LlmSettings
  chat?: DrawChatFn
  mode?: AgentMode
  history?: AgentHistoryTurn[]
  attachPreview?: boolean
  reference?: AgentReference
  resume?: boolean
  onEvent: (e: AgentEvent) => void
}): Promise<DrawDoc> {
  const { text, settings, chat, onEvent } = opts
  let doc = opts.doc
  onEvent({ kind: 'user', text })

  const mode = resolveMode(opts.mode, text, doc, Boolean(chat || settings))
  if (mode === 'local') {
    if (doc.level === 'paint') {
      onEvent({ kind: 'error', text: '写实上色要先连接 AI' })
      return doc
    }
    const steps = planLocal(text, doc)
    if (!steps.length) {
      onEvent({
        kind: 'error',
        text: isPainterly(text)
          ? '写实上色要先连接 AI'
          : '没听懂。试试「圆形红图标」「16 格草砖」「加一层」「填色」。',
      })
      return doc
    }
    const out = applyLocalSteps(doc, steps)
    for (const log of out.logs) onEvent({ kind: 'tool', text: log })
    onEvent({ kind: 'assistant', text: '已按口令改画稿。' })
    return out.doc
  }

  let sampledNote = ''
  if (opts.reference) {
    const sampled = sampleReference(opts.reference.rgba, opts.reference.width, opts.reference.height)
    sampledNote = `\n参考取样：${JSON.stringify(sampled)}。用这些色和光向，不要把参考图贴进图层。`
  }

  const preview = opts.attachPreview ? exportPngDataUrl(doc) : null
  const userText = `当前画稿：\n${JSON.stringify(snapshotForAgent(doc))}\n\n用户：${text}${sampledNote}`
  const userBlocks: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [
    { type: 'text', text: userText },
  ]
  if (preview) userBlocks.push({ type: 'image_url', image_url: { url: preview } })
  if (opts.reference?.dataUrl) userBlocks.push({ type: 'image_url', image_url: { url: opts.reference.dataUrl } })

  const messages: DrawChatMessage[] = [
    { role: 'system', content: DRAW_SYSTEM_PROMPT },
    ...historyMessages(opts.history),
    { role: 'user', content: userBlocks.length > 1 || preview || opts.reference?.dataUrl ? userBlocks : userText },
  ]

  const complete: DrawChatFn = chat
    ? chat
    : (nextMessages, tools) => {
        if (!settings) throw new Error('请先在设置中连接 AI，然后重试。')
        return chatCompletions(settings, nextMessages, tools)
      }

  let refineUsed = 0
  let adjustUsed = 0
  let lastDone = ''
  for (let i = 0; i < TOOL_ROUNDS; i += 1) {
    const reply = await complete(messages, [...TOOL_DEFS])
    messages.push(reply)
    const calls = reply.tool_calls || []
    const side = typeof reply.content === 'string' ? reply.content.trim() : ''
    if (side) onEvent({ kind: 'assistant', text: side })
    if (!calls.length) {
      if (!side) onEvent({ kind: 'assistant', text: lastDone || '画稿已改。' })
      if (i === 0 && !opts.resume) throw new Error('模型没有调用工具，画稿未改')
      return doc
    }
    let painted = false
    for (const call of calls) {
      let args: Record<string, unknown> = {}
      try {
        args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>
      } catch {
        args = {}
      }
      try {
        if (call.function.name === 'refine_subject' && refineUsed >= 1) {
          throw new Error('这轮已经提过一次')
        }
        if (call.function.name === 'adjust_subject' && adjustUsed >= 2) {
          throw new Error('这轮已经调过两次部件')
        }
        const out = executeOp(doc, call.function.name, args)
        doc = out.doc
        if (call.function.name === 'refine_subject') refineUsed += 1
        if (call.function.name === 'adjust_subject') adjustUsed += 1
        if (
          call.function.name === 'paint_subject' ||
          call.function.name === 'refine_subject' ||
          call.function.name === 'adjust_subject'
        ) {
          painted = true
        }
        lastDone = '画稿已改。'
        onEvent({ kind: 'tool', text: call.function.name })
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(out.result ?? 'ok'),
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        onEvent({ kind: 'error', text: msg })
        messages.push({ role: 'tool', tool_call_id: call.id, content: msg })
      }
    }
    if (painted && opts.attachPreview) {
      messages.push({
        role: 'user',
        content: [
          {
            type: 'text',
            text: '刚画完的画稿。看上一轮 tool 回的 hints，最多 refine_subject 一次（只做点名的动作），然后结束。',
          },
          { type: 'image_url', image_url: { url: exportPreviewDataUrl(doc, 384) } },
        ],
      })
    }
  }
  onEvent({ kind: 'continue', text: CONTINUE_TEXT })
  return doc
}

export function resolveMode(
  mode: AgentMode | undefined,
  text: string,
  doc: DrawDoc,
  llmReady: boolean,
): 'local' | 'llm' {
  if (mode === 'local' || mode === 'llm') return mode
  const localSteps = doc.level !== 'paint' ? planLocal(text, doc).length : 0
  const oilAsk = /油画|厚涂|铺大色|暗部|亮部|写实/.test(text)
  if (localSteps && !oilAsk) return 'local'
  if (llmReady) return 'llm'
  return 'local'
}

export function isPainterly(text: string): boolean {
  return /油画|厚涂|铺大色|暗部|亮部|写实|画一个|画一只|画一条|画个|画只/.test(text)
}

function historyMessages(history: AgentHistoryTurn[] | undefined): DrawChatMessage[] {
  if (!history?.length) return []
  return history.slice(-HISTORY_TURNS).map((turn) => ({
    role: turn.role,
    content: turn.text,
  }))
}

export function standaloneChat(): DrawChatFn | undefined {
  try {
    const settings = loadLlm()
    return (messages, tools) => chatCompletions(settings, messages, tools)
  } catch {
    return undefined
  }
}
