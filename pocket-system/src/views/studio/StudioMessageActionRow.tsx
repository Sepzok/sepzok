import { Button } from '../../components/Button'
import { useT } from '../../lib/i18n/react'
import {
  PROMPT_ACTION_GOT_IT,
  PROMPT_ACTION_PACK_APK,
  PROMPT_ACTION_PIN_ADD,
  PROMPT_ACTION_PIN_LATER,
  PROMPT_ACTION_OPEN_IDEA,
} from '../../lib/studio/transcriptPrompts'
import type { ChatMessage } from '../../types'
import { StudioAskOptions, StudioHomeOfferRow } from './StudioAskHud'
import {
  isPreviewFeedbackAsk,
  type StudioAskActions,
} from './studioModifyTypes'

/** Shared transcript action row (ask / prompt). Mount only where handlers exist. */
export function StudioMessageActionRow({
  message,
  liveAskId,
  busy,
  pinBusy,
  variant = 'ghost',
  onAnswerAsk,
  onReport,
  onDismissAsk,
  onPromptAction,
}: {
  message: ChatMessage
  liveAskId: string | null
  pinBusy?: boolean
  variant?: 'ghost' | 'default'
} & Pick<
  StudioAskActions,
  'busy' | 'onAnswerAsk' | 'onReport' | 'onDismissAsk' | 'onPromptAction'
>) {
  const tr = useT()
  if (message.kind === 'ask') {
    if (isPreviewFeedbackAsk(message.askPurpose)) return null
    const live = message.id === liveAskId
    return (
      <div
        className="chat-message-actions studio-message-actions"
        onClick={(event) => event.stopPropagation()}
      >
        <StudioAskOptions
          ask={{ purpose: message.askPurpose, options: message.askOptions }}
          busy={busy}
          disabled={!live}
          variant={variant}
          onAnswerAsk={onAnswerAsk}
          onReport={onReport}
        />
        {live && onDismissAsk ? (
          <button
            type="button"
            className="studio-ask-dismiss"
            onClick={() => void onDismissAsk()}
          >
            {tr('studio.ask.dismiss')}
          </button>
        ) : null}
      </div>
    )
  }
  if (
    message.kind === 'prompt' &&
    message.actions?.length &&
    onPromptAction
  ) {
    const taken = message.actionTaken
    const locked = Boolean(taken) || busy
    const add = message.actions.find((action) => action.id === PROMPT_ACTION_PIN_ADD)
    const pack = message.actions.find((action) => action.id === PROMPT_ACTION_PACK_APK)
    const later = message.actions.find(
      (action) => action.id === PROMPT_ACTION_PIN_LATER,
    )
    const gotIt = message.actions.find((action) => action.id === PROMPT_ACTION_GOT_IT)
    if (add || pack) {
      return (
        <div
          className="chat-message-actions studio-message-actions"
          onClick={(event) => event.stopPropagation()}
        >
          <StudioHomeOfferRow
            homeActions={{
              addLabel: add?.label,
              packLabel: pack?.label,
              laterLabel: later?.label,
              pinBusy,
              onAdd: () => onPromptAction(message, PROMPT_ACTION_PIN_ADD),
              onPack: () => onPromptAction(message, PROMPT_ACTION_PACK_APK),
              onLater: () => onPromptAction(message, PROMPT_ACTION_PIN_LATER),
            }}
            disabled={locked}
          />
        </div>
      )
    }
    if (gotIt && message.actions.length === 1) {
      if (taken) return null
      return (
        <div
          className="chat-message-actions studio-message-actions"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="host-action-bar">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onPromptAction(message, PROMPT_ACTION_GOT_IT)}
            >
              {gotIt.label}
            </Button>
          </div>
        </div>
      )
    }
    return (
      <div
        className="chat-message-actions studio-message-actions"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="host-action-bar">
          {message.actions.map((action) => (
            <Button
              key={action.id}
              size="sm"
              variant={action.variant === 'primary' ? 'primary' : 'ghost'}
              disabled={
                locked || (action.id === PROMPT_ACTION_PIN_ADD && pinBusy)
              }
              onClick={() => onPromptAction(message, action.id)}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>
    )
  }
  if (
    message.kind === 'idea' &&
    message.actions?.some((action) => action.id === PROMPT_ACTION_OPEN_IDEA) &&
    onPromptAction
  ) {
    const taken = message.actionTaken
    const locked = Boolean(taken) || busy
    return (
      <div
        className="chat-message-actions studio-message-actions studio-idea-open-row"
        onClick={(event) => event.stopPropagation()}
      >
        {message.actions.map((action) => (
          <button
            key={action.id}
            type="button"
            className="studio-idea-open"
            disabled={locked}
            onClick={() => onPromptAction(message, action.id)}
          >
            {action.label}
          </button>
        ))}
      </div>
    )
  }
  return null
}

export { StudioMessageActionRow as ChatMessageActionRow }
