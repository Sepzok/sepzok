import { useState, type MouseEvent } from 'react'
import { formatBubbleClock, messageLabel } from '../../lib/chat/bubbleMeta'
import type { ChatMessage } from '../../types'

const STAMP_IGNORE =
  'a, input, textarea, select, .chat-message-actions, .studio-message-actions, .chat-bubble-feedback, .bubble-detail-btn, .chat-bubble-fold-toggle, .studio-im-error-fold, .studio-im-process-head, .studio-im-process-msg-toggle, .studio-im-toggle'

export function bubbleStampClickIsBody(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true
  if (target.closest('.studio-create-im-bubble-select')) return true
  return !target.closest(STAMP_IGNORE)
}

export function useChatBubbleStamp() {
  const [openId, setOpenId] = useState<string | null>(null)
  return {
    isOpen: (id: string) => openId === id,
    stampClass: (id: string) => (openId === id ? ' is-stamp-open' : ''),
    onBubbleClick: (id: string, event: MouseEvent<HTMLElement>) => {
      if (!bubbleStampClickIsBody(event.target)) return
      setOpenId((cur) => (cur === id ? null : id))
    },
  }
}

export function chatBubbleStampText(message: ChatMessage): string {
  return `${messageLabel(message)} · ${formatBubbleClock(message)}`
}

export function ChatBubbleStamp({
  text,
  open,
}: {
  text: string
  open: boolean
}) {
  return (
    <div className="bubble-meta" hidden={!open}>
      <span>{text}</span>
    </div>
  )
}
