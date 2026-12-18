import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { ChatBubble } from '../../components/chat/ChatBubble'
import { ChatBubbleFeedbackRow } from '../../components/chat/ChatBubbleFeedbackRow'
import {
  requestReplyDislikeFeedback,
  requestReplyReportFeedback,
} from '../../lib/diagnostics/replyFeedback'
import { sendReplyHelpful } from '../../lib/diagnostics/replyReaction'
import {
  chatBubbleStampText,
  useChatBubbleStamp,
} from '../../components/chat/ChatBubbleStamp'
import { Notice } from '../../components/Notice'
import { speakAssistantDisplay } from '../../lib/chat/userSpeakDisplay.ts'
import { useT } from '../../lib/i18n/react'
import {
  messageErrorDetail,
  latestAssistantChatFaceId,
} from '../../lib/studio/imRows.ts'
import type { ChatMessage, PocketApp } from '../../types'
import { ChatTimelineSlot } from '../../components/chat/ChatTimeline'
import { StudioCreateGuideCard } from './StudioCreateGuideCard'
import { StudioErrorDetailFold } from './StudioErrorDetailFold'
import { StudioFinishNextStepsRow } from './StudioFinishNextStepsRow'
import { StudioMessageActionRow } from './StudioMessageActionRow'
import { shouldShowFinishNextSteps } from './studioFinishNextSteps'
import {
  activeAskMessageId,
  type StudioAskActions,
  type StudioCreateGuidePhase,
} from './studioModifyTypes'

export function StudioSimpleChat({
  autofixNote,
  onDismissAutofixNote,
  emptyCreatePicker,
  createGuidePhase,
  promptFilledHint,
  draft,
  draftImageCount,
  modifyCardRef,
  chatEndRef,
  messages,
  historyApp,
  onSend,
  onCreateGuideModifyNext,
  onCreateGuideSkip,
  ...ask
}: {
  autofixNote: string
  onDismissAutofixNote?: () => void
  emptyCreatePicker: ReactNode
  createGuidePhase: StudioCreateGuidePhase
  promptFilledHint: boolean
  draft: string
  draftImageCount: number
  modifyCardRef: RefObject<HTMLDivElement | null>
  chatEndRef: RefObject<HTMLDivElement | null>
  messages: ChatMessage[]
  historyApp?: PocketApp
  onSend: () => void
  onCreateGuideModifyNext?: () => void
  onCreateGuideSkip?: () => void
} & StudioAskActions) {
  const tr = useT()
  const stamp = useChatBubbleStamp()
  const listRef = useRef<HTMLDivElement>(null)
  const [hasPicker, setHasPicker] = useState(false)
  useLayoutEffect(() => {
    const root = listRef.current
    if (!root) return
    const next = root.querySelector('.create-guide-picker') != null
    setHasPicker((prev) => (prev === next ? prev : next))
  })
  const liveAskId = activeAskMessageId(
    messages,
    ask.awaitingUser,
    ask.hasLiveAsk,
  )
  const latestFaceId = useMemo(
    () => latestAssistantChatFaceId(messages),
    [messages],
  )
  return (
    <div className="studio-simple-chat">
      {autofixNote ? (
        <Notice tone="warn" compact onDismiss={onDismissAutofixNote}>
          {autofixNote}
        </Notice>
      ) : null}
      <div
        ref={listRef}
        className={
          hasPicker
            ? 'chat-list studio-simple-chat-list has-picker'
            : 'chat-list studio-simple-chat-list'
        }
      >
        {emptyCreatePicker}
        {createGuidePhase === 'awaitSend' || promptFilledHint ? (
          <Notice tone="ok" compact>
            {tr('chrome.createGuide.awaitSend')}
          </Notice>
        ) : null}
        {createGuidePhase === 'suggestModify' ? (
          <StudioCreateGuideCard
            busy={ask.busy}
            draft={draft}
            draftImageCount={draftImageCount}
            modifyCardRef={modifyCardRef}
            onSend={onSend}
            onCreateGuideModifyNext={onCreateGuideModifyNext}
            onCreateGuideSkip={onCreateGuideSkip}
          />
        ) : null}
        <ChatTimelineSlot app={historyApp}>
        {messages.map((m) => {
          const body = speakAssistantDisplay(m.role, m.content, tr)
          const failDetail = messageErrorDetail(m)
          const foldOff =
            m.kind === 'ask' ||
            m.kind === 'prompt' ||
            m.id === latestFaceId
          const showFeedback =
            m.role !== 'user' &&
            (m.kind === 'chat' || m.kind === 'hint' || !m.kind) &&
            stamp.isOpen(m.id)
          return (
            <ChatBubble
              key={m.id}
              message={m}
              body={body}
              markdown={m.role !== 'user'}
              fold={!foldOff}
              stampText={chatBubbleStampText(m)}
              stampOpen={stamp.isOpen(m.id)}
              onBubbleClick={(event) => stamp.onBubbleClick(m.id, event)}
              aigc={m.role !== 'user'}
              footer={
                showFeedback ? (
                  <ChatBubbleFeedbackRow
                    copyText={m.content}
                    onHelpful={() =>
                      sendReplyHelpful({ reply: m.content, surface: 'studio' })
                    }
                    onDislike={() =>
                      requestReplyDislikeFeedback({
                        reply: m.content,
                        diagnosticSurface: 'studio',
                        appId: historyApp?.id,
                      })
                    }
                    onReport={() =>
                      requestReplyReportFeedback({
                        reply: m.content,
                        diagnosticSurface: 'studio',
                        appId: historyApp?.id,
                      })
                    }
                  />
                ) : null
              }
              actions={
                <>
                  {failDetail ? (
                    <StudioErrorDetailFold
                      soft={m.content}
                      detail={failDetail}
                      onSendOfficial={
                        ask.onSendErrorDetail
                          ? () =>
                              ask.onSendErrorDetail?.({
                                soft: m.content,
                                detail: failDetail,
                              })
                          : undefined
                      }
                    />
                  ) : null}
                  <StudioMessageActionRow
                    message={m}
                    liveAskId={liveAskId}
                    busy={ask.busy}
                    pinBusy={ask.pinBusy}
                    onAnswerAsk={ask.onAnswerAsk}
                    onReport={ask.onReport}
                    onDismissAsk={ask.onDismissAsk}
                    onPromptAction={ask.onPromptAction}
                  />
                  {shouldShowFinishNextSteps(messages, m, ask) &&
                  ask.onSendUserText ? (
                    <StudioFinishNextStepsRow
                      message={m}
                      busy={ask.busy}
                      onPick={(text, directionOffer) => ask.onSendUserText?.(text, directionOffer)}
                    />
                  ) : null}
                </>
              }
            >
              {m.attachments?.length ? (
                <div className="studio-chat-thumbs">
                  {m.attachments.map((a) => (
                    <img
                      key={a.id}
                      src={a.dataUrl}
                      alt=""
                      className="studio-chat-thumb"
                    />
                  ))}
                </div>
              ) : null}
            </ChatBubble>
          )
        })}
        <div ref={chatEndRef} />
        </ChatTimelineSlot>
      </div>
    </div>
  )
}
