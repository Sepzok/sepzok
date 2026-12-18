import type { ChatMessage } from '../../types.ts'
import type { HostChatActionRecord } from '../hostAssistant/history.ts'

/** 首页对话里「正在哪个应用上创作 / 修改」的上下文（当前段）。 */
export type HostVoiceCreateContext = {
  appId: string
  name?: string
  source: 'handoff' | 'edit_app'
}

function messageAt(message: ChatMessage): number {
  return typeof message.createdAt === 'number' && message.createdAt > 0
    ? message.createdAt
    : 0
}

function considerAction(
  action: HostChatActionRecord,
  at: number,
  best: { at: number; ctx: HostVoiceCreateContext | null } | null,
): { at: number; ctx: HostVoiceCreateContext | null } | null {
  if (action.tool === 'edit_app') {
    const row: HostVoiceCreateContext = {
      appId: action.appId,
      ...(action.name ? { name: action.name } : {}),
      source: 'edit_app',
    }
    if (!best || at >= best.at) return { at, ctx: row }
    return best
  }
  if (action.tool === 'navigate_host' && action.destination === 'create') {
    if (!best || at >= best.at) return { at, ctx: null }
    return best
  }
  return best
}

/**
 * 从当前段消息里取最近的创作/修改应用：交接行与助手气泡上的 edit_app 动作。
 * 若更新的一轮通过 navigate_host(destination=create) 跳转到新建应用，则清空先前修改上下文。
 */
export function resolveHostVoiceCreateContext(
  messages: readonly ChatMessage[],
): HostVoiceCreateContext | null {
  let best: { at: number; ctx: HostVoiceCreateContext | null } | null = null
  for (const row of messages) {
    if (row.kind === 'handoff' && row.handoffAppId) {
      const at = messageAt(row)
      const ctx: HostVoiceCreateContext = {
        appId: row.handoffAppId,
        source: 'handoff',
      }
      if (!best || at >= best.at) best = { at, ctx }
      continue
    }
    if (row.role !== 'assistant' || !row.hostActions?.length) continue
    const at = messageAt(row)
    for (const action of row.hostActions) {
      best = considerAction(action, at, best)
    }
  }
  return best?.ctx ?? null
}

/** 当前段里最近一次「跳转到新建应用」的时间戳，用于清除本地临时 edit 上下文。 */
export function latestHostVoiceCreateResetAt(
  messages: readonly ChatMessage[],
): number {
  let latest = 0
  for (const row of messages) {
    if (row.role !== 'assistant' || !row.hostActions?.length) continue
    const at = messageAt(row)
    for (const action of row.hostActions) {
      if (action.tool === 'navigate_host' && action.destination === 'create') {
        if (at >= latest) latest = at
      }
    }
  }
  return latest
}