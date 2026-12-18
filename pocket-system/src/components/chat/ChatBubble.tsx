import { useState, type MouseEvent, type ReactNode } from 'react'
import { useT } from '../../lib/i18n/react'
import { bubbleClassName } from '../../lib/chat/bubbleClassName'
import { messageBodyFold } from '../../lib/chat/messageBodyFold'
import type { ChatMessage } from '../../types'
import { AiGeneratedBadge } from './AiGeneratedBadge'
import { ChatBubbleStamp } from './ChatBubbleStamp'
import { MarkdownBody } from './MarkdownBody'

/**
 * Shared conversation bubble: chrome, optional long-body fold, stamp, actions.
 * `interactive: false` keeps fold collapsed (hold underlay mirror).
 */
export function ChatBubble({
  message,
  body,
  stampText,
  stampOpen = false,
  onBubbleClick,
  fold = true,
  interactive = true,
  markdown = false,
  aigc = false,
  className = '',
  actions = null,
  footer = null,
  children = null,
}: {
  message: ChatMessage
  body: string
  stampText?: string
  stampOpen?: boolean
  onBubbleClick?: (event: MouseEvent<HTMLElement>) => void
  fold?: boolean
  interactive?: boolean
  /** Assistant bubbles: parse markdown (code, tables, links). User bubbles stay literal. */
  markdown?: boolean
  /** Permanent Plan A subtle AIGC mark under the bubble (assistant only). */
  aigc?: boolean
  className?: string
  actions?: ReactNode
  /** Under-bubble chrome (like / report / copy); outside bubble pad. */
  footer?: ReactNode
  children?: ReactNode
}) {
  const tr = useT()
  const foldInfo = fold ? messageBodyFold(body) : { needsFold: false, clampClass: 'bubble-body-clamp-4' as const }
  const [expanded, setExpanded] = useState(false)
  const showFold = foldInfo.needsFold
  const clamped = showFold && !(interactive && expanded)
  const align =
    message.role === 'user' || message.kind === 'choice' ? 'user' : 'assistant'

  const aigcMark = Boolean(aigc && align === 'assistant')
  const stampInMeta = Boolean(stampText && stampOpen && (aigcMark || footer))
  const showMetaRow = aigcMark || stampInMeta

  return (
    <div
      className={`chat-bubble-block is-${align}${showMetaRow ? ' has-external-meta' : ''}`}
      data-chat-bubble-block=""
    >
      <div
        className={`${bubbleClassName(message)}${stampOpen ? ' is-stamp-open' : ''}${className ? ` ${className}` : ''}`}
        data-chat-bubble=""
        data-fold={showFold ? (clamped ? 'collapsed' : 'expanded') : undefined}
        onClick={onBubbleClick}
      >
        {children}
        <div
          className={
            clamped
              ? `bubble-body ${markdown ? 'bubble-markdown-clamp' : foldInfo.clampClass}`
              : 'bubble-body'
          }
        >
          {markdown ? <MarkdownBody content={body} /> : body}
        </div>
        {showFold && interactive ? (
          <button
            type="button"
            className="chat-bubble-fold-toggle"
            data-testid="chat-bubble-fold-toggle"
            aria-expanded={!clamped}
            onClick={(event) => {
              event.stopPropagation()
              setExpanded((cur) => !cur)
            }}
          >
            {clamped
              ? tr('chat.bubble.expand')
              : tr('chat.bubble.collapse')}
          </button>
        ) : null}
        {actions}
        {stampText && !showMetaRow ? (
          <ChatBubbleStamp text={stampText} open={stampOpen} />
        ) : null}
      </div>
      {showMetaRow ? (
        <div className="chat-bubble-meta-row" data-testid="chat-bubble-meta-row">
          <div className="chat-bubble-meta-leading">
            {aigcMark ? <AiGeneratedBadge variant="subtle" /> : null}
            {stampInMeta ? (
              <span className="chat-bubble-meta-stamp">{stampText}</span>
            ) : null}
          </div>
          {footer}
        </div>
      ) : (
        footer
      )}
    </div>
  )
}
