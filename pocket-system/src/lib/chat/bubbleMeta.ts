import { collatorLocale, t } from '../i18n/runtime.ts'
import { formatTokenSpeed, tokensPerSecond } from '../llm/tokenSpeed.ts'
import type { ChatMessage, ChatMessageKind } from '../../types'

export function formatMsgTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(collatorLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

/** 气泡时间；有可计量速度时接上 tok/s */
export function formatBubbleClock(m: ChatMessage): string {
  const time = formatMsgTime(m.createdAt)
  const speed = formatTokenSpeed(tokensPerSecond(m.usage))
  return speed ? `${time} · ${speed}` : time
}

export function messageLabel(m: ChatMessage): string {
  if (m.kind === 'choice') return t('studio.msg.role.choice')
  if (m.role === 'user') return t('studio.msg.role.you')
  switch (m.kind as ChatMessageKind | undefined) {
    case 'thinking':
      return t('studio.msg.role.thinking')
    case 'tool':
      return t('studio.msg.role.tool')
    case 'status':
    case 'plan':
      return t('studio.msg.role.system')
    case 'usage':
      return t('studio.msg.role.token')
    case 'ask':
      return t('studio.msg.role.ask')
    case 'prompt':
      return t('studio.msg.role.prompt')
    case 'hint':
      return t('studio.msg.role.hint')
    case 'assistant':
      return t('studio.msg.role.assistant')
    case 'chat':
    default:
      return t('studio.msg.role.agent')
  }
}
