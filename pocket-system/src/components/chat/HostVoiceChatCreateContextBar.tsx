import { AppIconBadge } from '../AppIconBadge'
import { useT } from '../../lib/i18n/react'
import type { AppIcon } from '../../types'

export function HostVoiceChatCreateContextBar({
  appName,
  icon,
  onOpenCreate,
  testId = 'host-voice-chat-create-context',
}: {
  appName: string
  icon?: AppIcon | null
  onOpenCreate: () => void
  testId?: string
}) {
  const t = useT()
  return (
    <div
      className="host-voice-chat-create-context"
      data-testid={testId}
      role="status"
    >
      <AppIconBadge icon={icon ?? undefined} name={appName} size={28} lazy />
      <div className="host-voice-chat-create-context-text">
        <span className="host-voice-chat-create-context-title">{appName}</span>
        <span className="host-voice-chat-create-context-hint">
          {t('voiceChat.createContext.hint')}
        </span>
      </div>
      <button
        type="button"
        className="host-voice-chat-create-context-open"
        data-testid={`${testId}-open`}
        onClick={onOpenCreate}
      >
        {t('chat.handoff.open')}
      </button>
    </div>
  )
}