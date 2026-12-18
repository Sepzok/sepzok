import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { Modal } from '../../components/Modal'
import { useT } from '../../lib/i18n/react'
import {
  createPlanEdition,
  formatCreatePlanCard,
  type CreatePlan,
} from '../../lib/studio/createPlan.ts'
import { messageBodyFold } from '../../lib/chat/messageBodyFold'
import {
  buildImRows,
  createPlanToolDetail,
  findImProcess,
  imRowPageActions,
  isAssistantChatFace,
  latestAssistantChatFaceId,
} from '../../lib/studio/imRows.ts'
import {
  speakAssistantDisplay,
  speakDialogDisplay,
  speakForLive,
  isOffLocaleUserSpeak,
} from '../../lib/chat/userSpeakDisplay.ts'
import type { ChatMessage, PocketApp } from '../../types'
import { ChatTimelineSlot } from '../../components/chat/ChatTimeline'
import { AiGeneratedBadge } from '../../components/chat/AiGeneratedBadge'
import { ChatBubbleFeedbackRow } from '../../components/chat/ChatBubbleFeedbackRow'
import {
  requestReplyDislikeFeedback,
  requestReplyReportFeedback,
} from '../../lib/diagnostics/replyFeedback'
import { sendReplyHelpful } from '../../lib/diagnostics/replyReaction'
import {
  ChatBubbleStamp,
  chatBubbleStampText,
  useChatBubbleStamp,
} from './ChatBubbleStamp'
import { StudioMessageActionRow } from './StudioMessageActionRow'
import { StudioFinishNextStepsRow } from './StudioFinishNextStepsRow'
import { shouldShowFinishNextSteps } from './studioFinishNextSteps'
import {
  CHAT_SCROLL_PARENT_SELECTOR,
  PROCESS_MODAL_SCROLL_PARENT_SELECTOR,
  isNearScrollBottom,
  INLINE_PROCESS_SCROLL_SELECTOR,
  scrollChatToLatest,
  scrollRunningProcess,
} from './scrollChatToLatest'
import {
  CHAT_PREVIEW_MAX,
  bubbleClassName,
  processMessageFold,
  truncateForPreview,
} from './studioChatHelpers'
import { toolFailureDetail } from '../../lib/studio/studioToolFailures.ts'
import {
  ProcessModalLiveTail,
  ProcessOpenIcon,
  ProcessRunningStack,
  processStatusKey,
} from './StudioImProcessLive.tsx'
import { StudioErrorDetailFold } from './StudioErrorDetailFold'
import { StudioBubblePageLinks } from './StudioBubblePageLinks'
import { StudioProcessTechnicalLog } from './StudioProcessTechnicalLog.tsx'
import {
  activeAskMessageId,
  type StudioAskActions,
} from './studioModifyTypes'
function ChoiceBubbleBody({ message }: { message: ChatMessage }) {
  const tr = useT()
  const chips = message.choiceSnapshot?.filter((row) => row.label.trim()) ?? []
  const delta = message.choiceMode === 'delta'
  if (!chips.length) {
    return <div className="bubble-body">{message.content}</div>
  }
  const chipRow = (
    <div className="bubble-choice-chips">
      {chips.map((chip) => {
        const dim = chip.dimLabel?.trim() ?? ''
        return (
          <span key={chip.id} className="bubble-choice-chip">
            {dim ? <span className="bubble-choice-chip-dim">{dim}</span> : null}
            {chip.label}
          </span>
        )
      })}
    </div>
  )
  if (!delta) {
    return <div className="bubble-body">{chipRow}</div>
  }
  return (
    <div className="bubble-body">
      <div>{message.content}</div>
      <details className="bubble-choice-tail">
        <summary>
          <span className="bubble-choice-tail-label">
            {tr('studio.choice.currentPrefs')}
          </span>
          <span className="bubble-choice-tail-chevron" aria-hidden />
        </summary>
        {chipRow}
      </details>
    </div>
  )
}

function ProcessMessageList({
  messages,
  running,
  lastLine,
  onSendErrorDetail,
}: {
  messages: ChatMessage[]
  running?: boolean
  lastLine?: string
  onSendErrorDetail?: (input: { soft: string; detail: string }) => void
}) {
  const tr = useT()
  const stamp = useChatBubbleStamp()
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const endRef = useRef<HTMLDivElement>(null)
  const followInlineRef = useRef(true)
  const followOuterRef = useRef(true)
  const last = messages[messages.length - 1]
  const followKey = `${messages.length}:${last?.id ?? ''}:${running ? '1' : '0'}:${lastLine ?? ''}`

  useLayoutEffect(() => {
    const jump = () => {
      scrollRunningProcess(endRef.current, {
        inline: followInlineRef.current,
        outer: followOuterRef.current,
      })
    }
    jump()
    const id = requestAnimationFrame(jump)
    return () => cancelAnimationFrame(id)
  }, [followKey])

  useEffect(() => {
    const end = endRef.current
    if (!end) return
    const inline = end.closest(INLINE_PROCESS_SCROLL_SELECTOR)
    const outer = end.closest(PROCESS_MODAL_SCROLL_PARENT_SELECTOR)
    const stops: Array<() => void> = []
    if (inline instanceof HTMLElement && inline !== outer) {
      const onScroll = () => {
        followInlineRef.current = isNearScrollBottom(inline)
      }
      inline.addEventListener('scroll', onScroll, { passive: true })
      stops.push(() => inline.removeEventListener('scroll', onScroll))
    }
    if (outer instanceof HTMLElement) {
      const onScroll = () => {
        followOuterRef.current = isNearScrollBottom(outer)
      }
      outer.addEventListener('scroll', onScroll, { passive: true })
      stops.push(() => outer.removeEventListener('scroll', onScroll))
    }
    return () => {
      for (const stop of stops) stop()
    }
  }, [])

  return (
    <>
      {messages.map((m) => {
        if (m.kind === 'assistant' && isOffLocaleUserSpeak(m.content)) return null
        const failDetail = toolFailureDetail(m)
        const planDetail = createPlanToolDetail(m)
        const fold = processMessageFold(m.content, m.kind)
        const expanded = expandedIds.has(m.id)
        const dialogText = speakDialogDisplay(m.content, tr)
        const bodyClass =
          fold.needsFold && !expanded
            ? `bubble-body ${fold.clampClass}`
            : 'bubble-body'
        return (
          <div
            key={m.id}
            className={`${bubbleClassName(m)}${fold.needsFold ? ' studio-im-process-msg' : ''}${stamp.stampClass(m.id)}`}
            onClick={(event) => stamp.onBubbleClick(m.id, event)}
          >
            <div className={bodyClass}>{dialogText}</div>
            {fold.needsFold ? (
              <button
                type="button"
                className="studio-im-process-msg-toggle"
                aria-expanded={expanded}
                onClick={(event) => {
                  event.stopPropagation()
                  setExpandedIds((cur) => {
                    const next = new Set(cur)
                    if (next.has(m.id)) next.delete(m.id)
                    else next.add(m.id)
                    return next
                  })
                }}
              >
                {expanded
                  ? tr('studio.createIm.collapseMessage')
                  : tr('studio.createIm.expandMessage')}
              </button>
            ) : null}
            {planDetail ? (
              <StudioErrorDetailFold
                soft={m.content}
                detail={planDetail}
                leadKey="studio.createIm.planUpdateDetail"
              />
            ) : null}
            {failDetail ? (
              <StudioErrorDetailFold
                soft={m.content}
                detail={failDetail}
                onSendOfficial={
                  onSendErrorDetail
                    ? () =>
                        onSendErrorDetail({
                          soft: m.content,
                          detail: failDetail,
                        })
                    : undefined
                }
              />
            ) : null}
            <ChatBubbleStamp
              text={chatBubbleStampText(m)}
              open={stamp.isOpen(m.id)}
            />
          </div>
        )
      })}
      {running ? <ProcessModalLiveTail lastLine={lastLine || ''} /> : null}
      <div ref={endRef} />
    </>
  )
}

export function StudioImTranscript({
  messages,
  catalogTail = null,
  createPlan,
  busy,
  awaitingUser,
  stopped,
  failed,
  selectedId,
  onSelect,
  endRef,
  empty,
  historyApp,
  footHostedPromptId = null,
  ...ask
}: {
  messages: ChatMessage[]
  historyApp?: PocketApp
  /** Shown only while the full transcript is still empty. */
  catalogTail?: ChatMessage | null
  createPlan?: CreatePlan | null
  busy: boolean
  awaitingUser: boolean
  stopped?: boolean
  failed?: boolean
  selectedId?: string | null
  onSelect?: (message: ChatMessage) => void
  endRef?: RefObject<HTMLDivElement | null>
  empty?: ReactNode
  /** Open prompt whose actions already sit in the create foot — skip inline duplicate. */
  footHostedPromptId?: string | null
} & StudioAskActions) {
  const tr = useT()
  const shown = useMemo(
    () => (messages.length > 0 || !catalogTail ? messages : [catalogTail]),
    [messages, catalogTail],
  )
  const rows = useMemo(
    () => buildImRows(shown, { busy, awaitingUser, stopped, failed }),
    [shown, busy, awaitingUser, stopped, failed],
  )
  const currentEdition = createPlanEdition(createPlan)
  const pageActionsByRow = useMemo(
    () => imRowPageActions(rows, { currentEdition }),
    [rows, currentEdition],
  )
  const latestFaceId = useMemo(
    () => latestAssistantChatFaceId(shown),
    [shown],
  )
  const [openProcessId, setOpenProcessId] = useState<string | null>(null)
  const [expandedFaceIds, setExpandedFaceIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const stamp = useChatBubbleStamp()
  const liveAskId = activeAskMessageId(messages, awaitingUser, ask.hasLiveAsk)
  const openProcess = findImProcess(rows, openProcessId)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setExpandedFaceIds(new Set())
  }, [latestFaceId])

  useLayoutEffect(() => {
    const root = rootRef.current
    const pane = root?.closest<HTMLElement>(CHAT_SCROLL_PARENT_SELECTOR)
    if (!root || !pane) return
    const onScroll = () => {
      pane.dataset.readingHistory = String(!isNearScrollBottom(pane))
    }
    // Expanding an archive (including its async body) must not move its header.
    let archiveHeight = 0
    const follow = () => {
      const height = Array.from(root.querySelectorAll<HTMLElement>(
        '.studio-archive > .studio-archive-content',
      )).reduce((sum, body) => sum + body.offsetHeight, 0)
      const grew = height > archiveHeight
      archiveHeight = height
      if (grew) {
        onScroll()
        return
      }
      if (pane.dataset.readingHistory === 'true') return
      scrollChatToLatest(endRef?.current ?? null)
    }
    follow()
    pane.addEventListener('scroll', onScroll, { passive: true })
    const observer = new ResizeObserver(follow)
    observer.observe(root.querySelector('.chat-timeline') ?? root)
    return () => {
      observer.disconnect()
      pane.removeEventListener('scroll', onScroll)
      delete pane.dataset.readingHistory
    }
  }, [endRef, historyApp?.id])

  useLayoutEffect(() => {
    const pane = rootRef.current?.closest<HTMLElement>(CHAT_SCROLL_PARENT_SELECTOR)
    if (pane && pane.dataset.readingHistory !== 'true') {
      scrollChatToLatest(endRef?.current ?? null)
    }
  }, [endRef, rows])

  useLayoutEffect(() => {
    if (!selectedId) return
    const root = rootRef.current
    if (!root) return
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(selectedId)
        : selectedId.replace(/["\\]/g, '')
    const node = root.querySelector(`[data-message-id="${escaped}"]`)
    if (!(node instanceof HTMLElement)) return
    node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId])

  useEffect(() => {
    if (!openProcessId) return
    if (!findImProcess(rows, openProcessId)) {
      setOpenProcessId(null)
    }
  }, [openProcessId, rows])

  return (
    <div
      ref={rootRef}
      className="studio-im-transcript"
      aria-busy={busy || undefined}
    >
      <ChatTimelineSlot app={historyApp} foldArchives>
      {empty}
      {rows.map((row, index) => {
        const prev = rows[index - 1]
        const sideChange = Boolean(prev && prev.side !== row.side)
        const className = `studio-im-row${sideChange ? ' is-side-change' : ''}`
        if (row.type === 'process') {
          const running = row.status === 'running'
          const canOpen = row.messages.length > 0
          const statusLabel = tr(processStatusKey(row.status))
          const liveLast = speakForLive(row.lastLine, tr)
          if (running && canOpen) {
            return (
              <StudioProcessTechnicalLog
                key={row.id}
                busy
                messages={row.messages}
              >
                <div
                  className={`${className} studio-im-process is-running is-inline`}
                  data-testid="create-inline-process"
                >
                  <div className="studio-im-inline-scroll">
                    <ProcessMessageList
                      messages={row.messages}
                      running
                      lastLine={row.lastLine}
                      onSendErrorDetail={ask.onSendErrorDetail}
                    />
                  </div>
                </div>
              </StudioProcessTechnicalLog>
            )
          }
          const stack = running ? (
            <ProcessRunningStack
              lastLine={row.lastLine}
              statusLabel={statusLabel}
              allowLead={row.messages.length > 0}
            />
          ) : (
            <span className="studio-im-process-stack">
              <span className="studio-im-process-lead">
                {statusLabel}
                {liveLast ? ` · ${liveLast}` : ''}
              </span>
            </span>
          )
          return (
            <div
              key={row.id}
              className={`${className} studio-im-process${running ? ' is-running' : ''}`}
            >
              {canOpen ? (
                <button
                  type="button"
                  className="studio-im-process-head studio-im-process-summary"
                  aria-haspopup="dialog"
                  aria-label={statusLabel}
                  onClick={() => setOpenProcessId(row.id)}
                >
                  {stack}
                  <span className="studio-im-toggle" aria-hidden>
                    <ProcessOpenIcon />
                  </span>
                </button>
              ) : (
                <div className="studio-im-process-head">
                  <div className="studio-im-process-summary">{stack}</div>
                </div>
              )}
              {row.errorDetail ? (
                <StudioErrorDetailFold
                  soft={row.lastLine || statusLabel}
                  detail={row.errorDetail}
                  onSendOfficial={
                    ask.onSendErrorDetail
                      ? () =>
                          ask.onSendErrorDetail?.({
                            soft: row.lastLine || statusLabel,
                            detail: row.errorDetail!,
                          })
                      : undefined
                  }
                />
              ) : null}
              {!running && row.status === 'done' ? (
                <StudioBubblePageLinks
                  actions={pageActionsByRow.get(row.id) ?? []}
                />
              ) : null}
            </div>
          )
        }
        const m = row.message
        const selected = selectedId === m.id
        const planCard = m.kind === 'plan'
        const spoken = speakAssistantDisplay(m.role, m.content, tr)
        const chatFace = isAssistantChatFace(m)
        const latestChatFace = chatFace && m.id === latestFaceId
        const olderFaceFold =
          chatFace && !latestChatFace ? messageBodyFold(spoken) : null
        const faceExpanded = expandedFaceIds.has(m.id)
        const { preview, truncated, foldToggle } = planCard
          ? {
              preview: formatCreatePlanCard(createPlan, m.content),
              truncated: false,
              foldToggle: false,
            }
          : latestChatFace
            ? { preview: spoken, truncated: false, foldToggle: false }
            : olderFaceFold
              ? {
                  preview: spoken,
                  truncated: olderFaceFold.needsFold && !faceExpanded,
                  foldToggle: olderFaceFold.needsFold,
                }
              : {
                  ...truncateForPreview(spoken, CHAT_PREVIEW_MAX),
                  foldToggle: false,
                }
        const bodyClamp =
          !planCard &&
          truncated &&
          m.kind !== 'ask' &&
          m.kind !== 'prompt'
        const showNext =
          Boolean(ask.onSendUserText) &&
          shouldShowFinishNextSteps(shown, m, {
            busy,
            awaitingUser,
            hasLiveAsk: ask.hasLiveAsk,
          })
        const showAigcMeta =
          chatFace || (m.role === 'assistant' && m.kind === 'hint')
        const stampOpen = stamp.isOpen(m.id)
        return (
          <div
            key={row.id}
            className={`studio-im-expand-block${showAigcMeta ? ' has-external-meta' : ''}`}
          >
            <div
              className={`${className} ${bubbleClassName(m)}${row.process ? ' has-attached-process' : ''}${selected ? ' is-selected' : ''}${stamp.stampClass(m.id)}`}
              data-message-id={m.id}
              data-testid={planCard ? 'create-plan-card' : undefined}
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
              {m.kind === 'choice' ? (
                <ChoiceBubbleBody message={m} />
              ) : row.selectable ? (
                <button
                  type="button"
                  className="studio-create-im-bubble-select"
                  onClick={() => onSelect?.(m)}
                >
                  <span
                    className={
                      bodyClamp
                        ? 'bubble-body bubble-body-clamp-4'
                        : 'bubble-body'
                    }
                  >
                    {preview}
                  </span>
                </button>
              ) : (
                <div
                  className={
                    bodyClamp
                      ? 'bubble-body bubble-body-clamp-4'
                      : 'bubble-body'
                  }
                >
                  {preview}
                </div>
              )}
              {foldToggle ? (
                <button
                  type="button"
                  className="studio-im-process-msg-toggle"
                  data-testid="studio-im-chat-face-fold"
                  aria-expanded={faceExpanded}
                  onClick={(event) => {
                    event.stopPropagation()
                    setExpandedFaceIds((cur) => {
                      const next = new Set(cur)
                      if (next.has(m.id)) next.delete(m.id)
                      else next.add(m.id)
                      return next
                    })
                  }}
                >
                  {faceExpanded
                    ? tr('studio.createIm.collapseMessage')
                    : tr('studio.createIm.expandMessage')}
                </button>
              ) : null}
              {row.process ? (
                <button
                  type="button"
                  className="studio-im-toggle studio-im-chat-process"
                  aria-haspopup="dialog"
                  aria-label={tr('studio.createIm.process')}
                  onClick={(event) => {
                    event.stopPropagation()
                    const processId = row.process?.id
                    if (processId) setOpenProcessId(processId)
                  }}
                >
                  <ProcessOpenIcon />
                </button>
              ) : null}
              {row.errorDetail ? (
                <StudioErrorDetailFold
                  soft={m.content}
                  detail={row.errorDetail}
                  onSendOfficial={
                    ask.onSendErrorDetail
                      ? () =>
                          ask.onSendErrorDetail?.({
                            soft: m.content,
                            detail: row.errorDetail!,
                          })
                      : undefined
                  }
                />
              ) : null}
              {row.process && row.process.status === 'done' ? (
                <StudioBubblePageLinks
                  actions={pageActionsByRow.get(row.id) ?? []}
                />
              ) : null}
              {m.kind === 'idea' && showNext ? (
                <StudioFinishNextStepsRow
                  message={m}
                  busy={busy}
                  onPick={(text, directionOffer) => ask.onSendUserText?.(text, directionOffer)}
                />
              ) : null}
              {m.kind === 'ask' ||
              (m.kind === 'prompt' && m.id === footHostedPromptId) ? null : (
                <StudioMessageActionRow
                  message={m}
                  liveAskId={liveAskId}
                  busy={busy}
                  pinBusy={ask.pinBusy}
                  onAnswerAsk={ask.onAnswerAsk}
                  onReport={ask.onReport}
                  onDismissAsk={ask.onDismissAsk}
                  onPromptAction={ask.onPromptAction}
                />
              )}
              {!showAigcMeta ? (
                <ChatBubbleStamp
                  text={chatBubbleStampText(m)}
                  open={stampOpen}
                />
              ) : null}
            </div>
            {showAigcMeta ? (
              <div
                className="chat-bubble-meta-row"
                data-testid="chat-bubble-meta-row"
              >
                <div className="chat-bubble-meta-leading">
                  <AiGeneratedBadge variant="subtle" />
                  {stampOpen ? (
                    <span className="chat-bubble-meta-stamp">
                      {chatBubbleStampText(m)}
                    </span>
                  ) : null}
                </div>
                {stampOpen ? (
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
                ) : null}
              </div>
            ) : null}
            {m.kind !== 'idea' && showNext ? (
              <StudioFinishNextStepsRow
                message={m}
                busy={busy}
                onPick={(text, directionOffer) => ask.onSendUserText?.(text, directionOffer)}
              />
            ) : null}
          </div>
        )
      })}
      <div ref={endRef} />
      </ChatTimelineSlot>
      {openProcess ? (
        <Modal
          className="studio-im-process-modal"
          title={tr('studio.createIm.process')}
          confirmLabel={tr('chrome.common.close')}
          showCancel={false}
          onConfirm={() => setOpenProcessId(null)}
          onCancel={() => setOpenProcessId(null)}
        >
          <ProcessMessageList
            messages={openProcess.messages}
            running={openProcess.status === 'running'}
            lastLine={openProcess.lastLine}
            onSendErrorDetail={ask.onSendErrorDetail}
          />
        </Modal>
      ) : null}
    </div>
  )
}
