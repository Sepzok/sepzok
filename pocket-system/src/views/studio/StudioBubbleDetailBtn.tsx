import { BubbleDetailIcon } from './StudioBubbleDetailIcon'

export function StudioBubbleDetailBtn({
  label,
  title,
  content,
  onOpen,
}: {
  label: string
  title: string
  content: string
  onOpen: (title: string, content: string) => void
}) {
  return (
    <button
      type="button"
      className="bubble-detail-btn"
      aria-label={label}
      title={label}
      onClick={() => onOpen(title, content)}
    >
      <BubbleDetailIcon />
    </button>
  )
}
