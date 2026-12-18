/** SLM replies should stay short. Thinking is opt-in.
 * Qwen 3.5 still reasons after `/no_think` in the user text; native ChatML
 * prefills an empty `<think></think>` instead. Tiny models copy a trailing
 * `/no_think` into short replies (especially translations), so Qwen 3.5
 * prompts must not carry that mark.
 */
import { ONDEVICE_MODEL_ROWS } from './catalog.generated.ts'

export const ONDEVICE_NO_THINK_MARK = '/no_think'

const CONTROL_MARK_RE = /[/／]\s*no[\s_-]*think\b|[/／]\s*不思考|[/／]\s*不打算想/gi
const BARE_NO_THINK_RE = /\bno[_-]*think\b/gi

export function usesOnDeviceEmptyThinkPrefill(modelId?: string): boolean {
  const id = String(modelId || '')
  return ONDEVICE_MODEL_ROWS.some((row) => row.id === id && row.emptyThinkPrefill === true)
}

export function stripOnDeviceControlMarks(text: string): string {
  return String(text || '')
    .replace(CONTROL_MARK_RE, '')
    .replace(BARE_NO_THINK_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

export function stripOnDeviceThink(text: string): string {
  return stripOnDeviceControlMarks(
    String(text || '')
      .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
      .replace(/<think\b[^>]*>[\s\S]*$/i, ''),
  )
}

function appendNoThinkMark(text: string): string {
  const trimmed = String(text || '').trim()
  if (!trimmed) return trimmed
  if (trimmed.includes(ONDEVICE_NO_THINK_MARK)) return trimmed
  return `${trimmed} ${ONDEVICE_NO_THINK_MARK}`
}

function rewriteLastUserText(text: string, skipMark: boolean): string {
  return skipMark ? stripOnDeviceControlMarks(text) : appendNoThinkMark(text)
}

export function applyOnDeviceNoThink<
  T extends { role: string; content: string | Array<Record<string, unknown>> },
>(messages: readonly T[], enableThinking = false, modelId = ''): T[] {
  if (enableThinking) return messages.map((row) => ({ ...row }))
  const skipMark = !modelId || usesOnDeviceEmptyThinkPrefill(modelId)
  let lastUser = -1
  for (let i = 0; i < messages.length; i += 1) {
    if (messages[i].role === 'user') lastUser = i
  }
  return messages.map((row, i) => {
    if (i !== lastUser) return { ...row }
    const content = row.content
    if (typeof content === 'string') {
      return { ...row, content: rewriteLastUserText(content, skipMark) }
    }
    if (!Array.isArray(content)) return { ...row }
    const parts = content.map((part) => ({ ...part }))
    for (let p = parts.length - 1; p >= 0; p -= 1) {
      if (typeof parts[p].text === 'string') {
        parts[p] = {
          ...parts[p],
          text: rewriteLastUserText(String(parts[p].text), skipMark),
        }
        return { ...row, content: parts }
      }
    }
    if (skipMark) return { ...row, content: parts }
    return { ...row, content: [...parts, { type: 'text', text: ONDEVICE_NO_THINK_MARK }] }
  })
}
