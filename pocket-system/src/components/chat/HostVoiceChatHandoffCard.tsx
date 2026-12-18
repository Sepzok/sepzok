import { AppIconBadge } from '../AppIconBadge'
import { useT } from '../../lib/i18n/react'
import type { AppIcon } from '../../types'

export function HostVoiceChatHandoffCard({
  appName,
  icon,
  onOpen,
  testId,
}: {
  appName: string
  icon?: AppIcon | null
  onOpen: () => void
  testId?: string
}) {
  const t = useT()
  return (
    <article className="host-voice-chat-handoff-card" data-testid={testId}>
      <AppIconBadge icon={icon ?? undefined} name={appName} size={36} lazy />
      <div className="host-voice-chat-handoff-card-text">
        <span className="host-voice-chat-handoff-card-title">
          {t('chat.handoff.started')}
        </span>
        <span className="host-voice-chat-handoff-card-sub">{appName}</span>
      </div>
      <button
        type="button"
        className="host-voice-chat-handoff-card-action"
        onClick={onOpen}
      >
        {t('chat.handoff.open')}
      </button>
    </article>
  )
}