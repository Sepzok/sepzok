import { useState } from 'react'
import { isCloudBuild } from '../../lib/cloud/index.ts'
import { writeClipboardText } from '../../lib/clipboardHost'
import { isReplyHelpfulMarked } from '../../lib/diagnostics/replyReaction'
import { useT } from '../../lib/i18n/react'
import { HostToast } from '../HostToast'

function IconFlag() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        d="M4 22V4M4 4h12l-2 4 2 4H4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconThumbsUp() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <g transform="scale(1,-1) translate(0,-24)">
        <path
          d="M10 15v4a3 3 0 0 0 3 3l1-5 4-3V3H7.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10zM17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

function IconThumbsDown() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path
        d="M10 15v4a3 3 0 0 0 3 3l1-5 4-3V3H7.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10zM17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconCopy() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <rect
        x="9"
        y="9"
        width="13"
        height="13"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Under-bubble chrome: 有帮助 / 不满意 / 举报 / copy.
 * 有帮助 sends an anonymous helpful count to the cloud (no reply body) and
 * dedupes locally per reply text. 不满意 and 举报 still open the feedback form.
 * Each action is shown only when the caller passes its handler, so a bubble never
 * reaches the general feedback form by default. Copy always shows.
 * Callers mount only while that bubble's stamp is open; copy uses stored text.
 */
export function ChatBubbleFeedbackRow({
  copyText,
  onHelpful,
  onDislike,
  onReport,
}: {
  copyText: string
  onHelpful?: () => Promise<unknown>
  onDislike?: () => void
  onReport?: () => void
}) {
  const tr = useT()
  const [toast, setToast] = useState('')
  const [toastTone, setToastTone] = useState<'ok' | 'error'>('ok')
  const [helpful, setHelpful] = useState(() => isReplyHelpfulMarked(copyText))

  return (
    <>
      <div
        className="chat-bubble-feedback chat-message-actions"
        data-testid="chat-bubble-feedback"
        onClick={(event) => event.stopPropagation()}
      >
        {onHelpful && isCloudBuild() ? (
          <button
            type="button"
            className={`chat-bubble-feedback-btn${helpful ? ' is-active' : ''}`}
            data-testid="chat-bubble-helpful"
            aria-label={tr('chat.bubble.helpful')}
            title={tr('chat.bubble.helpful')}
            aria-pressed={helpful}
            onClick={() => {
              if (helpful) return
              void onHelpful()
                .then(() => {
                  setHelpful(true)
                })
                .catch(() => {
                  setToastTone('error')
                  setToast(tr('chat.bubble.helpfulFailed'))
                })
            }}
          >
            <IconThumbsUp />
          </button>
        ) : null}
        {onDislike ? (
          <button
            type="button"
            className="chat-bubble-feedback-btn"
            data-testid="chat-bubble-dislike"
            aria-label={tr('chat.bubble.dislike')}
            title={tr('chat.bubble.dislike')}
            onClick={onDislike}
          >
            <IconThumbsDown />
          </button>
        ) : null}
        {onReport ? (
          <button
            type="button"
            className="chat-bubble-feedback-btn"
            data-testid="chat-bubble-report"
            aria-label={tr('chat.bubble.report')}
            title={tr('chat.bubble.report')}
            onClick={onReport}
          >
            <IconFlag />
          </button>
        ) : null}
        <button
          type="button"
          className="chat-bubble-feedback-btn"
          data-testid="chat-bubble-copy"
          aria-label={tr('chat.bubble.copy')}
          onClick={() => {
            void writeClipboardText(copyText)
              .then(() => {
                setToastTone('ok')
                setToast(tr('chat.bubble.copied'))
              })
              .catch(() => {
                setToastTone('error')
                setToast(tr('chat.bubble.copyFailed'))
              })
          }}
        >
          <IconCopy />
        </button>
      </div>
      <HostToast
        message={toast}
        tone={toastTone}
        overApp
        onDismiss={() => setToast('')}
      />
    </>
  )
}
