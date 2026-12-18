import type { ChatMessage } from '../../types'
import type { HarnessSessionMessage } from './types'

/** Chat-grade rows for evolution (drop tool/thinking/status noise). */
export function toHarnessMessages(
  messages: Array<Pick<ChatMessage, 'role' | 'content' | 'kind'> | HarnessSessionMessage>,
): HarnessSessionMessage[] {
  const out: HarnessSessionMessage[] = []
  for (const m of messages) {
    const kind = 'kind' in m ? m.kind : undefined
    if (kind && kind !== 'chat' && kind !== 'assistant') continue
    if (m.role !== 'user' && m.role !== 'assistant' && m.role !== 'system') continue
    const content = typeof m.content === 'string' ? m.content.trim() : ''
    if (!content) continue
    out.push({
      role: m.role,
      content,
      ...(kind ? { kind } : {}),
    })
  }
  return out
}

/** Exclusive-end slice of unanalyzed messages. */
export function sliceUnanalyzed(
  messages: HarnessSessionMessage[],
  analyzedThrough: number,
): HarnessSessionMessage[] {
  const start = Math.max(0, Math.min(analyzedThrough, messages.length))
  return messages.slice(start)
}

export function sessionTitleFromMessages(
  messages: HarnessSessionMessage[],
  fallback = '未命名会话',
): string {
  const firstUser = messages.find((m) => m.role === 'user')
  if (!firstUser) return fallback
  const t = firstUser.content.replace(/\s+/g, ' ').trim()
  if (!t) return fallback
  return t.length > 40 ? `${t.slice(0, 40)}…` : t
}
