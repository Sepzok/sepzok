import { useEffect, useState } from 'react'

/** 超过这个时间还没有回复，把提示换成「稍长」说明，避免像卡住。 */
export const CHAT_PENDING_SLOW_MS = 8000

/**
 * 等待助手回复时的占位气泡：用户发出话后立刻出现，回复写入或失败时由调用方移除。
 * 同一实例持续存在时，换 `key` 重新计时。
 */
export function ChatPendingReply({
  label,
  slowLabel,
  slowAfterMs = CHAT_PENDING_SLOW_MS,
  testId = 'chat-pending-reply',
}: {
  label: string
  slowLabel: string
  slowAfterMs?: number
  testId?: string
}) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), slowAfterMs)
    return () => window.clearTimeout(timer)
  }, [slowAfterMs])

  return (
    <div
      className="chat-bubble-block is-assistant"
      role="status"
      aria-live="polite"
      data-testid={testId}
      data-pending-slow={slow ? '1' : undefined}
    >
      <div className="bubble bubble-assistant chat-pending-reply">
        <span className="chat-pending-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="chat-pending-label">{slow ? slowLabel : label}</span>
      </div>
    </div>
  )
}
