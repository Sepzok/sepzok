import { toolBubbleTone } from './agent/toolNarrative.ts'
import type { ChatMessage, PocketApp } from '../types.ts'

export type ChatMessageGroup =
  | { type: 'tool-run'; messages: ChatMessage[] }
  | { type: 'single'; message: ChatMessage }

function isToolMessage(m: ChatMessage): boolean {
  return (m.kind || 'chat') === 'tool'
}

function isInProgressTool(m: ChatMessage): boolean {
  return isToolMessage(m) && toolBubbleTone(m.content) === 'tool'
}

function isSettledTool(m: ChatMessage): boolean {
  if (!isToolMessage(m)) return false
  const tone = toolBubbleTone(m.content)
  return tone === 'ok' || tone === 'err'
}

/**
 * On tool_end: replace the trailing in-progress tool bubble when present;
 * otherwise append a new tool message.
 */
export function applyToolEndToMessages(
  messages: ChatMessage[],
  endMsg: ChatMessage,
): ChatMessage[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isInProgressTool(messages[i]!)) {
      const next = messages.slice()
      next[i] = {
        ...messages[i]!,
        content: endMsg.content,
        detail: endMsg.detail,
        createdAt: endMsg.createdAt,
      }
      return next
    }
    // Only walk back through trailing tool noise; stop at non-tool.
    if (!isToolMessage(messages[i]!)) break
  }
  return [...messages, endMsg]
}

/** Apply tool_end to an app snapshot (immutable). */
export function applyToolEndToApp(
  base: PocketApp,
  endMsg: ChatMessage,
): PocketApp {
  return {
    ...base,
    messages: applyToolEndToMessages(base.messages, endMsg),
  }
}

/**
 * Legacy / defensive: adjacent in-progress + settled tool rows → keep settled only.
 */
export function collapseToolStartEndPairs(
  messages: ChatMessage[],
): ChatMessage[] {
  const out: ChatMessage[] = []
  for (let i = 0; i < messages.length; i++) {
    const cur = messages[i]!
    const next = messages[i + 1]
    if (
      next &&
      isInProgressTool(cur) &&
      isSettledTool(next)
    ) {
      out.push(next)
      i++
      continue
    }
    out.push(cur)
  }
  return out
}

/** Collapse start/end pairs, then group consecutive tool messages. */
export function groupChatMessages(messages: ChatMessage[]): ChatMessageGroup[] {
  const collapsed = collapseToolStartEndPairs(messages)
  const groups: ChatMessageGroup[] = []
  let i = 0
  while (i < collapsed.length) {
    const m = collapsed[i]!
    if (!isToolMessage(m)) {
      groups.push({ type: 'single', message: m })
      i++
      continue
    }
    const run: ChatMessage[] = []
    while (i < collapsed.length && isToolMessage(collapsed[i]!)) {
      run.push(collapsed[i]!)
      i++
    }
    groups.push({ type: 'tool-run', messages: run })
  }
  return groups
}
