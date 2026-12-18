import { getLocale } from '../../lib/i18n/runtime.ts'
import { formatSegmentTime } from '../../lib/chatTimeline/gap.ts'
import { useT } from '../../lib/i18n/react'

/**
 * 对话里的分隔线：「以下是新对话」「以下开始创作」等。
 * 首页对话与创作对话共用，保证两边同一个说法、同一种样子。
 */
export function ChatDivider({
  label,
  at,
  marker,
  testId,
}: {
  label: string
  /** 带时间时在标签后显示；不传则只显示标签。 */
  at?: number
  /** 写入 `data-segment-start`，供创作时间线定位跳转。 */
  marker?: string
  testId?: string
}) {
  return (
    <div
      className="chat-segment-line"
      data-segment-start={marker}
      data-testid={testId}
      role="separator"
    >
      <span className="chat-segment-label">
        <span className="chat-segment-title">{label}</span>
        {at != null ? (
          <span className="chat-segment-time">
            {formatSegmentTime(at, getLocale())}
          </span>
        ) : null}
      </span>
    </div>
  )
}

/**
 * 首页对话里「已开始创作」一行：只在对话线上留痕，点按钮去对应应用。
 * 应用还在时才会出现（见 store.appendVoiceChatHandoff，应用首次落盘后才记）。
 */
export function ChatHandoffRow({
  onOpen,
  testId,
}: {
  onOpen: () => void
  testId?: string
}) {
  const tr = useT()
  return (
    <div className="chat-handoff-row" data-testid={testId}>
      <span className="chat-handoff-text">{tr('chat.handoff.started')}</span>
      <button
        type="button"
        className="chat-handoff-action"
        onClick={onOpen}
      >
        {tr('chat.handoff.open')}
      </button>
    </div>
  )
}
