import { useMemo, type ReactNode, type RefObject } from 'react'
import type { PocketApp } from '../../types'
import { ChatTimelineSlot } from '../../components/chat/ChatTimeline'
import type { ChatMessageGroup } from '../../lib/chatMessageGroups'
import {
  resolveToolBubbleDisplay,
  toolBubbleTone,
} from '../../lib/agent/toolNarrative'
import { Notice } from '../../components/Notice'
import { useT } from '../../lib/i18n/react'
import {
  messageErrorDetail,
  isAssistantChatFace,
  latestAssistantChatFaceId,
} from '../../lib/studio/imRows.ts'
import { StudioBubbleDetailBtn } from './StudioBubbleDetailBtn'
import { StudioErrorDetailFold } from './StudioErrorDetailFold'
import { StudioFinishNextStepsRow } from './StudioFinishNextStepsRow'
import { StudioMessageActionRow } from './StudioMessageActionRow'
import { shouldShowFinishNextSteps } from './studioFinishNextSteps'
import { StudioCreateGuideCard } from './StudioCreateGuideCard'
import {
  ChatBubbleStamp,
  chatBubbleStampText,
  useChatBubbleStamp,
} from './ChatBubbleStamp'
import {
  CHAT_PREVIEW_MAX,
  THINKING_PREVIEW_MAX,
  bubbleClassName,
  formatMsgTime,
  messageLabel,
  truncateForPreview,
} from './studioChatHelpers'
import {
  activeAskMessageId,
  type StudioAskActions,
  type StudioCreateGuidePhase,
} from './studioModifyTypes'

export function StudioTechnicalChat({
  autofixNote,
  onDismissAutofixNote,
  emptyCreatePicker,
  createGuidePhase,
  promptFilledHint,
  draft,
  draftImageCount,
  modifyCardRef,
  chatEndRef,
  messageGroups,
  historyApp,
  onSend,
  onCreateGuideModifyNext,
  onCreateGuideSkip,
  onOpenMessageDetail,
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
  messageGroups: ChatMessageGroup[]
  historyApp?: PocketApp
  onSend: () => void
  onCreateGuideModifyNext?: () => void
  onCreateGuideSkip?: () => void
  onOpenMessageDetail: (title: string, content: string) => void
} & StudioAskActions) {
  const tr = useT()
  const stamp = useChatBubbleStamp()
  const flatMessages = useMemo(
    () =>
      messageGroups.flatMap((g) =>
        g.type === 'single' ? [g.message] : g.messages,
      ),
    [messageGroups],
  )
  const liveAskId = activeAskMessageId(
    flatMessages,
    ask.awaitingUser,
    ask.hasLiveAsk,
  )
  const latestFaceId = useMemo(
    () => latestAssistantChatFaceId(flatMessages),
    [flatMessages],
  )
  return (
    <>
      <div className="panel-body">
        {autofixNote ? (
          <Notice tone="warn" compact onDismiss={onDismissAutofixNote}>
            {autofixNote}
          </Notice>
        ) : null}

        <div className="chat-list">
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
          {messageGroups.map((group) => {
            if (group.type === 'tool-run') {
              const first = group.messages[0]!
              const groupKey = group.messages.map((m) => m.id).join(':')
              return (
                <div
                  key={groupKey}
                  className={`bubble bubble-assistant bubble-tool bubble-tool-group${stamp.stampClass(groupKey)}`}
                  onClick={(event) => stamp.onBubbleClick(groupKey, event)}
                >
                  <div className="tool-run-list">
                    {group.messages.map((m) => {
                      const { narrative, detail } = resolveToolBubbleDisplay(
                        m.content,
                        m.detail,
                      )
                      const tone = toolBubbleTone(m.content)
                      return (
                        <div
                          key={m.id}
                          className={`tool-run-row tool-run-row-${tone}`}
                        >
                          <span className="tool-run-narrative">{narrative}</span>
                          {detail ? (
                            <StudioBubbleDetailBtn
                              label={tr('studio.chat.detail')}
                              title={tr('studio.chat.toolDetailTitle')}
                              content={detail}
                              onOpen={onOpenMessageDetail}
                            />
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                  <ChatBubbleStamp
                    text={tr('studio.chat.toolGroupMeta', {
                      time: formatMsgTime(first.createdAt),
                    })}
                    open={stamp.isOpen(groupKey)}
                  />
                </div>
              )
            }

            const m = group.message
            const label = messageLabel(m)
            const kind = m.kind || 'chat'
            const previewMax =
              kind === 'thinking' ? THINKING_PREVIEW_MAX : CHAT_PREVIEW_MAX
            const keepLatestFaceFull =
              isAssistantChatFace(m) && m.id === latestFaceId
            const shouldTruncate =
              !keepLatestFaceFull &&
              m.role !== 'user' &&
              (kind === 'chat' ||
                kind === 'assistant' ||
                kind === 'thinking' ||
                m.content.length > previewMax)
            const { preview, truncated } = shouldTruncate
              ? truncateForPreview(m.content, previewMax)
              : { preview: m.content, truncated: false }
            const clampClass =
              truncated && kind === 'thinking'
                ? 'bubble-body bubble-body-clamp-2'
                : truncated
                  ? 'bubble-body bubble-body-clamp-4'
                  : 'bubble-body'
            const failDetail = messageErrorDetail(m)
            return (
              <div
                key={m.id}
                className={`${bubbleClassName(m)}${stamp.stampClass(m.id)}`}
                onClick={(event) => stamp.onBubbleClick(m.id, event)}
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
                <div className={clampClass}>{preview}</div>
                {truncated ? (
                  <StudioBubbleDetailBtn
                    label={tr('studio.chat.viewAll')}
                    title={label}
                    content={m.content}
                    onOpen={onOpenMessageDetail}
                  />
                ) : null}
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
                  variant="default"
                  onAnswerAsk={ask.onAnswerAsk}
                  onReport={ask.onReport}
                  onDismissAsk={ask.onDismissAsk}
                  onPromptAction={ask.onPromptAction}
                />
                {shouldShowFinishNextSteps(flatMessages, m, ask) &&
                ask.onSendUserText ? (
                  <StudioFinishNextStepsRow
                    message={m}
                    busy={ask.busy}
                    onPick={(text, directionOffer) => ask.onSendUserText?.(text, directionOffer)}
                  />
                ) : null}
                <ChatBubbleStamp
                  text={chatBubbleStampText(m)}
                  open={stamp.isOpen(m.id)}
                />
              </div>
            )
          })}
          <div ref={chatEndRef} />
          </ChatTimelineSlot>
        </div>
      </div>
    </>
  )
}
