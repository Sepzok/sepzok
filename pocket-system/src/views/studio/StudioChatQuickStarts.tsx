import type { CreateImQuickStart } from '../../lib/studio/createImQuickStarts.ts'

/** 对话页空态：「找灵感」下面的方向快速开始，一排 glass-chip。 */
export function StudioChatQuickStarts({
  items,
  disabled,
  onPick,
}: {
  items: readonly CreateImQuickStart[]
  disabled: boolean
  onPick: (id: string, label: string) => void
}) {
  if (!items.length) return null
  return (
    <div
      className="studio-chat-empty__starts"
      data-testid="create-chat-quick-starts"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="glass-chip"
          data-testid={`create-chat-quick-start-${item.id}`}
          disabled={disabled}
          onClick={() => onPick(item.id, item.label)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
