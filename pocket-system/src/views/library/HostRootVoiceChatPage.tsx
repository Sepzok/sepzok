import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/Button'
import { Modal } from '../../components/Modal'
import { ChatBubble } from '../../components/chat/ChatBubble'
import { ChatBubbleFeedbackRow } from '../../components/chat/ChatBubbleFeedbackRow'
import { ChatPendingReply } from '../../components/chat/ChatPendingReply'
import { ChatDivider } from '../../components/chat/ChatSegmentDivider.tsx'
import { HostVoiceChatCreateContextBar } from '../../components/chat/HostVoiceChatCreateContextBar.tsx'
import { HostVoiceChatHandoffCard } from '../../components/chat/HostVoiceChatHandoffCard.tsx'
import { StudioAskOptions } from '../studio/StudioAskHud'
import {
  questionBefore,
  requestReplyDislikeFeedback,
  requestReplyReportFeedback,
} from '../../lib/diagnostics/replyFeedback'
import { sendReplyHelpful } from '../../lib/diagnostics/replyReaction'
import { PointsGateNotice } from '../../components/PointsGateNotice'
import { aiGuidance } from '../../lib/firstRun/aiGuidance.ts'
import { isLocalChatPinned } from '../../lib/voiceChat/route.ts'
import {
  chatBubbleStampText,
  useChatBubbleStamp,
} from '../../components/chat/ChatBubbleStamp'
import {
  HostChatThreadFrame,
  type HostChatSendPayload,
} from '../../components/HostChatThreadFrame'
import { registerHostChatComposerBridge } from '../../lib/mobile/hostChatComposerBridge.ts'
import { clearHostChatDraft } from '../../lib/mobile/hostChatDraft.ts'
import { useT } from '../../lib/i18n/react'
import { getLocale } from '../../lib/i18n/runtime.ts'
import {
  applyChatScroll,
  CHAT_NEAR_BOTTOM_PX,
  formatSegmentTime,
  isNearScrollBottom,
  scrollTopAfterPrepend,
  shouldStayFollowingOnScroll,
  type ScrollMetrics,
} from '../../lib/chatTimeline/gap.ts'
import type { VoiceChatFailure } from '../../lib/voiceChat/talk.ts'
import {
  isVoiceChatBusy,
  readVoiceChatReplyPhase,
  retryVoiceChatReply,
  subscribeVoiceChatBusy,
  talkVoiceChat,
} from '../../lib/voiceChat/talk.ts'
import {
  HOME_VOICE_GUIDANCE_CHIP_VISIBLE,
  homeSuggestionRow,
  resolveHomeGuidance,
  type HomeGuidancePrompt,
} from '../../lib/voiceChat/homeGuidance.ts'
import {
  latestHostVoiceCreateResetAt,
  resolveHostVoiceCreateContext,
} from '../../lib/voiceChat/createContext.ts'
import { executeHostAssistantTool } from '../../lib/hostAssistant/tools.ts'
import { isHomeCustomizeAvailable } from '../../lib/homeCustomize/available.ts'
import { useHostVoiceChatRoute } from '../../lib/voiceChat/useHostVoiceChatRoute.ts'
import {
  loadVoiceChatMessages,
  readVoiceChatArchive,
  startNewVoiceChatSegment,
  subscribeVoiceChat,
} from '../../lib/voiceChat/store.ts'
import {
  buildVoiceChatThreadItems,
  initialVoiceChatArchiveFrom,
  isThreadChatMessage,
  trailingVoiceChatLiveAskId,
  trailingVoiceChatNextStepsSource,
  visibleArchiveEndIndex,
  type VoiceChatThreadItem,
} from '../../lib/voiceChat/thread.ts'
import { useSuggestionBatches } from '../../hooks/useSuggestionBatches.ts'
import type { SettingsPage } from '../../lib/settingsNav.ts'
import type { AppIcon, ChatMessage } from '../../types'
import '../../components/host-voice-chat-surface.css'

function readVoiceChatMessagesSnapshot(): ChatMessage[] {
  return loadVoiceChatMessages()
}

const SCROLL_LOAD_OLDER_TOP_PX = 80

function composerFocused(): boolean {
  const active = document.activeElement
  return Boolean(active?.closest?.('.host-chat-composer'))
}

export type HostRootVoiceChatSheetSlots = {
  head: HTMLElement | null
  foot: HTMLElement | null
}

export type HostVoiceChatLookupApp = (
  appId: string,
) => { name: string; icon?: AppIcon | null } | null

export function HostRootVoiceChatPage({
  presentation = 'page',
  onBack,
  onGoSettings,
  onOpenCreate,
  lastApp,
  lookupApp,
  launcherAppCount,
  sheetSlots,
}: {
  presentation?: 'page' | 'sheet'
  onBack: () => void
  onGoSettings?: (section?: SettingsPage) => void
  /** 首页对话里「已开始创作」一行的入口：打开对应应用的创作。 */
  onOpenCreate?: (appId: string) => void
  /** 上次使用的轻应用；空对话里给出「修改」示范问法。 */
  lastApp?: { id: string; name: string } | null
  /** 按 id 解析轻应用名称与图标（创作上下文条 / 交接卡）。 */
  lookupApp?: HostVoiceChatLookupApp
  /** 首页上能看到的应用个数；决定空态引导是「想做什么」还是「改 / 整理」。 */
  launcherAppCount: number
  /** When presentation is sheet, header / foot are portaled into ContextSheetShell slots. */
  sheetSlots?: HostRootVoiceChatSheetSlots
}) {
  const t = useT()
  const stamp = useChatBubbleStamp()
  const { route, gate } = useHostVoiceChatRoute()
  const routeBlocked = route === 'none'
  const [failure, setFailure] = useState<VoiceChatFailure | null>(null)
  const needsSetup = failure?.action === 'login' || failure?.reason === 'need_ai' ||
    failure?.reason === 'route_unavailable'
  const guide = routeBlocked || needsSetup ? aiGuidance(isLocalChatPinned()) : null
  const guideBody = guide?.page === 'online-account'
    ? t('chrome.channelGuide.chatLogin') : guide ? t(guide.body) : ''
  const [newChatOpen, setNewChatOpen] = useState(false)
  const [promptsExpanded, setPromptsExpanded] = useState(false)
  const [promptEditApp, setPromptEditApp] = useState<{
    appId: string
    name?: string
    at: number
  } | null>(null)
  const busy = useSyncExternalStore(
    subscribeVoiceChatBusy,
    isVoiceChatBusy,
    () => false,
  )
  const replyPhase = useSyncExternalStore(
    subscribeVoiceChatBusy,
    readVoiceChatReplyPhase,
    () => 'thinking' as const,
  )
  const messages = useSyncExternalStore(
    subscribeVoiceChat,
    readVoiceChatMessagesSnapshot,
    readVoiceChatMessagesSnapshot,
  )
  const archive = useSyncExternalStore(
    subscribeVoiceChat,
    readVoiceChatArchive,
    readVoiceChatArchive,
  )
  const [archiveFrom, setArchiveFrom] = useState(() =>
    initialVoiceChatArchiveFrom(readVoiceChatArchive().length),
  )
  const listRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const prependRef = useRef<{ height: number; top: number } | null>(null)
  const skipStickRef = useRef(false)
  const loadingOlderRef = useRef(false)
  const followingRef = useRef(true)
  const lastScrollMetricsRef = useRef<ScrollMetrics | null>(null)
  const [showJumpToLatest, setShowJumpToLatest] = useState(false)

  useEffect(() => {
    setArchiveFrom((prev) =>
      Math.max(prev, initialVoiceChatArchiveFrom(archive.length)),
    )
  }, [archive.length])

  const archiveTo = useMemo(
    () => visibleArchiveEndIndex(archive.length, archiveFrom),
    [archive.length, archiveFrom],
  )
  const visibleArchive = useMemo(
    () => archive.slice(archiveFrom, archiveTo),
    [archive, archiveFrom, archiveTo],
  )

  /** 当前段没有任何对话正文（可能只剩「已开始创作」留痕）：显示问候与示范问法。 */
  const currentSegmentBlank = useMemo(
    () => !messages.some(isThreadChatMessage),
    [messages],
  )

  const createContext = useMemo(() => {
    const fromMessages = resolveHostVoiceCreateContext(messages)
    if (fromMessages) return fromMessages
    if (!promptEditApp) return null
    if (latestHostVoiceCreateResetAt(messages) >= promptEditApp.at) return null
    return {
      appId: promptEditApp.appId,
      ...(promptEditApp.name ? { name: promptEditApp.name } : {}),
      source: 'edit_app' as const,
    }
  }, [messages, promptEditApp])

  const resolveAppDisplay = useCallback(
    (appId: string, hintName?: string) => {
      const hit = lookupApp?.(appId)
      return {
        name: hit?.name ?? hintName ?? appId,
        icon: hit?.icon ?? null,
      }
    },
    [lookupApp],
  )

  const threadItems = useMemo(
    () =>
      buildVoiceChatThreadItems({
        archive: visibleArchive,
        current: messages,
        now: Date.now(),
      }),
    [visibleArchive, messages],
  )

  const recordScrollMetrics = useCallback((list: HTMLDivElement) => {
    lastScrollMetricsRef.current = {
      scrollTop: list.scrollTop,
      clientHeight: list.clientHeight,
      scrollHeight: list.scrollHeight,
    }
  }, [])

  const scrollToLatest = useCallback(
    (behavior: ScrollBehavior = 'auto') => {
      const list = listRef.current
      if (list) {
        applyChatScroll(list, behavior)
        recordScrollMetrics(list)
        followingRef.current = true
        setShowJumpToLatest(false)
        return
      }
      endRef.current?.scrollIntoView({ block: 'end', behavior })
      followingRef.current = true
      setShowJumpToLatest(false)
    },
    [recordScrollMetrics],
  )

  const loadOlderArchive = useCallback(() => {
    if (loadingOlderRef.current) return
    setArchiveFrom((from) => {
      if (from <= 0) return from
      loadingOlderRef.current = true
      const list = listRef.current
      if (list) {
        prependRef.current = { height: list.scrollHeight, top: list.scrollTop }
      }
      skipStickRef.current = true
      return Math.max(0, from - 1)
    })
  }, [])

  useLayoutEffect(() => {
    const pending = prependRef.current
    const list = listRef.current
    if (pending && list) {
      prependRef.current = null
      list.scrollTop = scrollTopAfterPrepend(
        pending.height,
        pending.top,
        list.scrollHeight,
      )
      recordScrollMetrics(list)
    }
    loadingOlderRef.current = false
  }, [threadItems, recordScrollMetrics])

  useEffect(() => {
    if (skipStickRef.current) {
      skipStickRef.current = false
      return
    }
    if (!followingRef.current) return
    scrollToLatest('auto')
  }, [
    threadItems,
    messages.length,
    failure?.message,
    busy,
    scrollToLatest,
  ])

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const onScroll = () => {
      const next: ScrollMetrics = {
        scrollTop: list.scrollTop,
        clientHeight: list.clientHeight,
        scrollHeight: list.scrollHeight,
      }
      const near = isNearScrollBottom(next, CHAT_NEAR_BOTTOM_PX)
      if (
        !near &&
        shouldStayFollowingOnScroll(
          lastScrollMetricsRef.current,
          next,
          followingRef.current,
          CHAT_NEAR_BOTTOM_PX,
        )
      ) {
        scrollToLatest('auto')
        return
      }
      lastScrollMetricsRef.current = next
      followingRef.current = near
      const canJump =
        !near && list.scrollHeight > list.clientHeight + CHAT_NEAR_BOTTOM_PX
      setShowJumpToLatest(canJump)
      if (list.scrollTop <= SCROLL_LOAD_OLDER_TOP_PX) {
        loadOlderArchive()
      }
    }
    onScroll()
    list.addEventListener('scroll', onScroll, { passive: true })
    return () => list.removeEventListener('scroll', onScroll)
  }, [loadOlderArchive, scrollToLatest])

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const onResize = () => {
      const list = listRef.current
      if (!list) return
      if (
        followingRef.current ||
        isNearScrollBottom(list, CHAT_NEAR_BOTTOM_PX) ||
        composerFocused()
      ) {
        scrollToLatest('auto')
      }
    }
    vv.addEventListener('resize', onResize)
    return () => vv.removeEventListener('resize', onResize)
  }, [scrollToLatest])

  // Suggestion chips may wrap and grow the foot. The list viewport shrinks;
  // if the reader is still following the live tail, pin so bubbles stay above.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list || typeof ResizeObserver === 'undefined') return
    const pinIfFollowing = () => {
      if (!followingRef.current) return
      scrollToLatest('auto')
    }
    const ro = new ResizeObserver(pinIfFollowing)
    ro.observe(list)
    return () => ro.disconnect()
  }, [scrollToLatest])

  const talkDeps = {
    onFailure: (next: VoiceChatFailure) => setFailure(next),
  }

  const send = useCallback(
    (payload: HostChatSendPayload) => {
      if (routeBlocked) return
      const text = payload.text.trim()
      if (!text && !payload.images.length) return
      // Asks stay above the composer while the reader may be scrolled up.
      // A send is a new turn: follow it, same as starting a fresh segment.
      followingRef.current = true
      clearHostChatDraft()
      setFailure(null)
      void talkVoiceChat(
        {
          text,
          images: payload.images,
        },
        talkDeps,
      )
    },
    [routeBlocked],
  )

  /** 空态引导：按当下情景（路线、额度、应用个数）选问法，点一下发出该句。 */
  const guidance = useMemo(
    () =>
      resolveHomeGuidance({
        route,
        gateState: gate.state,
        launcherAppCount,
        organizeAvailable: isHomeCustomizeAvailable(),
        lastAppId: lastApp?.id,
        lastAppName: lastApp?.name,
      }),
    [route, gate.state, launcherAppCount, lastApp?.id, lastApp?.name],
  )
  /** 新的一段还没有正文：线程里只留问候。问法和追加建议都在输入框上方。 */
  const showGreeting = currentSegmentBlank && guidance.greetingKey !== null

  const guidancePromptIds = useMemo(
    () => guidance.prompts.map((p) => p.id).join('\0'),
    [guidance.prompts],
  )

  useEffect(() => {
    setPromptsExpanded(false)
  }, [guidancePromptIds])

  useEffect(() => {
    if (!promptEditApp) return
    if (latestHostVoiceCreateResetAt(messages) >= promptEditApp.at) {
      setPromptEditApp(null)
      return
    }
    const fromMessages = resolveHostVoiceCreateContext(messages)
    if (
      fromMessages &&
      fromMessages.appId === promptEditApp.appId &&
      fromMessages.source === 'edit_app'
    ) {
      setPromptEditApp(null)
    }
  }, [messages, promptEditApp])

  const sendPrompt = useCallback(
    (item: HomeGuidancePrompt) => {
      const text = item.labelParams
        ? t(item.labelKey, item.labelParams)
        : t(item.labelKey)
      if (item.action) {
        // 目标已知：直接进入对应对话，与助手工具走同一个宿主动作。
        if (routeBlocked) return
        const args =
          item.action.tool === 'edit_app'
            ? { appId: item.action.appId, seedDraft: text }
            : item.action.tool === 'navigate_host'
              ? {
                  destination: item.action.destination,
                  seedDraft: text,
                  ...(item.action.ideaHandoff ? { ideaHandoff: true } : {}),
                }
              : { request: text }
        const showOpenFailed = () => {
          setFailure({
            message: t('library.chats.voice.promptActionFailed'),
            reason: 'generic',
            action: 'none',
          })
        }
        void executeHostAssistantTool(item.action.tool, JSON.stringify(args))
          .then((result) => {
            if (result.error) {
              showOpenFailed()
              return
            }
            if (item.action.tool === 'edit_app') {
              setPromptEditApp({
                appId: item.action.appId,
                ...(item.labelParams?.name
                  ? { name: item.labelParams.name }
                  : {}),
                at: Date.now(),
              })
            } else if (
              item.action.tool === 'navigate_host' &&
              item.action.destination === 'create'
            ) {
              setPromptEditApp(null)
            }
          })
          .catch(showOpenFailed)
        return
      }
      send({ text, images: [] })
    },
    [routeBlocked, send, t],
  )

  const guidancePrompts = () => {
    const prompts = promptsExpanded
      ? guidance.prompts
      : guidance.prompts.slice(0, HOME_VOICE_GUIDANCE_CHIP_VISIBLE)
    const hiddenCount =
      guidance.prompts.length - HOME_VOICE_GUIDANCE_CHIP_VISIBLE
    const showMoreToggle = !promptsExpanded && hiddenCount > 0
    return (
      <div
        className={
          promptsExpanded
            ? 'host-voice-chat-empty-suggestions is-above-composer is-compact-row is-expanded'
            : 'host-voice-chat-empty-suggestions is-above-composer is-compact-row'
        }
        role="group"
        aria-label={t('library.chats.voice.prompts')}
        data-testid="host-root-voice-chat-prompts"
      >
        {prompts.map((item) => (
          <button
            key={item.id}
            type="button"
            className="host-voice-chat-empty-chip glass-chip"
            data-testid={`host-root-voice-chat-prompt-${item.id}`}
            disabled={busy}
            onClick={() => sendPrompt(item)}
          >
            <span className="host-voice-chat-empty-chip-label">
              {item.labelParams
                ? t(item.labelKey, item.labelParams)
                : t(item.labelKey)}
            </span>
          </button>
        ))}
        {showMoreToggle ? (
          <button
            type="button"
            className="host-voice-chat-prompts-more"
            data-testid="host-root-voice-chat-prompts-more"
            disabled={busy}
            aria-expanded={false}
            onClick={() => setPromptsExpanded(true)}
          >
            <span>{t('voiceChat.prompts.more')}</span>
            <svg
              className="host-voice-chat-prompts-more-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
        ) : null}
        {promptsExpanded && hiddenCount > 0 ? (
          <button
            type="button"
            className="host-voice-chat-prompts-more"
            data-testid="host-root-voice-chat-prompts-collapse"
            disabled={busy}
            aria-expanded
            onClick={() => setPromptsExpanded(false)}
          >
            <span>{t('voiceChat.prompts.collapse')}</span>
            <svg
              className="host-voice-chat-prompts-more-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        ) : null}
      </div>
    )
  }

  useEffect(() => {
    registerHostChatComposerBridge({
      send,
      busy,
      blocked: routeBlocked,
      allowMedia: true,
    })
    return () => registerHostChatComposerBridge(null)
  }, [busy, routeBlocked, send])

  const onRetryReply = () => {
    setFailure(null)
    void retryVoiceChatReply(talkDeps).then((ok) => {
      if (ok) setFailure(null)
    })
  }

  // 反馈里的「我的问题」要跨段找：用整条线上的文字消息，而不是只看当前段。
  const threadMessages = threadItems.flatMap((item) =>
    item.type === 'message' ? [item.message] : [],
  )
  const threadIndex = new Map(threadMessages.map((m, i) => [m.id, i] as const))

  // 输入框上方只留一排。留在对话里的合格追加换掉默认问法；
  // 用户一发话、回复在途、失败或没有路线时回到问法（或什么都不画）。
  const trailingNextStepsSource = useMemo(
    () => trailingVoiceChatNextStepsSource(messages),
    [messages],
  )
  const trailingNextSteps = trailingNextStepsSource?.steps ?? []
  const nextStepsBatch = useSuggestionBatches({
    sourceKey: trailingNextStepsSource?.messageId ?? '',
    initialSteps: trailingNextSteps,
    replyText: trailingNextStepsSource?.replyText ?? '',
    surface: 'home',
  })
  const liveAskId = useMemo(
    () => trailingVoiceChatLiveAskId(messages),
    [messages],
  )
  const suggestionRow = liveAskId
    ? 'none'
    : homeSuggestionRow({
        promptCount: guidance.prompts.length,
        nextStepCount: trailingNextSteps.length,
        nextStepsHeld: busy || failure !== null || routeBlocked,
      })

  useLayoutEffect(() => {
    if (!followingRef.current) return
    scrollToLatest('auto')
  }, [suggestionRow, trailingNextSteps.length, promptsExpanded, scrollToLatest])

  const renderThreadItem = (item: VoiceChatThreadItem) => {
    if (item.type === 'divider') {
      const newBelow = item.labelKind === 'newBelow'
      return (
        <ChatDivider
          key={item.key}
          label={
            newBelow
              ? t('chat.segment.newBelow')
              : formatSegmentTime(item.at, getLocale())
          }
          at={newBelow ? item.at : undefined}
          marker={String(item.at)}
          testId="host-root-voice-chat-divider"
        />
      )
    }
    if (item.type === 'handoff') {
      const appId = item.message.handoffAppId
      if (!appId || !onOpenCreate) return null
      const display = resolveAppDisplay(appId)
      return (
        <HostVoiceChatHandoffCard
          key={item.key}
          testId="host-root-voice-chat-handoff"
          appName={display.name}
          icon={display.icon}
          onOpen={() => onOpenCreate(appId)}
        />
      )
    }
    const m = item.message
    const index = threadIndex.get(m.id) ?? -1
    const bubble = (
      <ChatBubble
        key={m.id}
        message={m}
        body={m.content.trim()}
        markdown={m.role !== 'user'}
        fold={false}
        stampText={chatBubbleStampText(m)}
        stampOpen={stamp.isOpen(m.id)}
        onBubbleClick={(event) => stamp.onBubbleClick(m.id, event)}
        aigc={m.role === 'assistant'}
        actions={
          m.role === 'assistant' && m.kind === 'ask' && m.askOptions?.length ? (
            <div
              className="chat-message-actions studio-message-actions"
              data-testid="host-root-voice-chat-ask-options"
              onClick={(event) => event.stopPropagation()}
            >
              <StudioAskOptions
                ask={{
                  purpose: m.askPurpose ?? 'choice',
                  options: m.askOptions,
                  question: m.content,
                }}
                busy={busy}
                disabled={m.id !== liveAskId || routeBlocked}
                onAnswerAsk={(answer) => send({ text: answer, images: [] })}
              />
            </div>
          ) : null
        }
        footer={
          m.role === 'assistant' && stamp.isOpen(m.id) ? (
            <ChatBubbleFeedbackRow
              copyText={m.content}
              onHelpful={() =>
                sendReplyHelpful({ reply: m.content, surface: 'voice' })
              }
              onDislike={() =>
                requestReplyDislikeFeedback({
                  reply: m.content,
                  question: questionBefore(threadMessages, index),
                  diagnosticSurface: 'home-chat',
                })
              }
              onReport={() =>
                requestReplyReportFeedback({
                  reply: m.content,
                  question: questionBefore(threadMessages, index),
                  diagnosticSurface: 'home-chat',
                })
              }
            />
          ) : null
        }
      />
    )
    if (m.role === 'assistant') {
      return (
        <div key={m.id} className="host-voice-chat-turn">
          {bubble}
        </div>
      )
    }
    return bubble
  }

  const headerEnd =
    messages.length > 0 ? (
      <button
        type="button"
        className="host-page-head-action host-voice-chat-head-new"
        data-testid="host-root-voice-chat-new"
        disabled={busy}
        onClick={() => setNewChatOpen(true)}
      >
        {t('voiceChat.newSegment.button')}
      </button>
    ) : null

  const footNode = (
    <div className="host-root-voice-chat-foot">
      {routeBlocked ? (
        <>
          {gate.state === 'exhausted' ? (
            <PointsGateNotice snapshot={gate} appId={null} onGoSettings={onGoSettings} />
          ) : guide ? (
            <div className="voice-chat-route-fallback-notice" role="status"
              data-testid="voice-chat-route-fallback-notice">
              <p className="points-gate-notice-body">{guideBody}</p>
              <div className="points-gate-notice-actions">
                <Button variant="primary" data-testid="voice-chat-route-fallback-action"
                  onClick={() => onGoSettings?.(guide.page)}>
                  {t(guide.action)}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      {suggestionRow === 'guidance' ? guidancePrompts() : null}
      {suggestionRow === 'nextSteps' ? (
        <>
          <div
            className="host-voice-chat-empty-suggestions is-above-composer is-sentence"
            role="group"
            aria-label={t('voiceChat.nextSteps.label')}
            data-testid="host-root-voice-chat-next-steps"
          >
            {nextStepsBatch.steps.map((step) => (
              <button
                key={step}
                type="button"
                className="host-voice-chat-empty-chip glass-chip"
                disabled={busy}
                onClick={() => send({ text: step, images: [] })}
              >
                <span className="host-voice-chat-empty-chip-label">{step}</span>
              </button>
            ))}
            <span
              className="host-voice-chat-next-steps-controls"
              data-testid="host-root-voice-chat-next-steps-controls"
            >
              {nextStepsBatch.batchCount > 1 ? (
                <>
                  <button
                    type="button"
                    className="host-voice-chat-next-steps-ctrl"
                    data-testid="host-root-voice-chat-next-steps-prev"
                    aria-label={t('voiceChat.nextSteps.prevBatch')}
                    disabled={
                      busy ||
                      nextStepsBatch.refreshing ||
                      !nextStepsBatch.canPrev
                    }
                    onClick={nextStepsBatch.prevBatch}
                  >
                    ‹
                  </button>
                  <span
                    className="host-voice-chat-next-steps-page"
                    data-testid="host-root-voice-chat-next-steps-page"
                  >
                    {nextStepsBatch.batchIndex + 1}/{nextStepsBatch.batchCount}
                  </span>
                  <button
                    type="button"
                    className="host-voice-chat-next-steps-ctrl"
                    data-testid="host-root-voice-chat-next-steps-next"
                    aria-label={t('voiceChat.nextSteps.nextBatch')}
                    disabled={
                      busy ||
                      nextStepsBatch.refreshing ||
                      !nextStepsBatch.canNext
                    }
                    onClick={nextStepsBatch.nextBatch}
                  >
                    ›
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="host-voice-chat-next-steps-ctrl is-refresh"
                data-testid="host-root-voice-chat-next-steps-refresh"
                aria-busy={nextStepsBatch.refreshing || undefined}
                disabled={busy || nextStepsBatch.refreshing}
                onClick={nextStepsBatch.refresh}
              >
                {nextStepsBatch.refreshing
                  ? t('voiceChat.nextSteps.refreshing')
                  : t('voiceChat.nextSteps.refresh')}
              </button>
            </span>
          </div>
          {nextStepsBatch.error ? (
            <div
              className="host-voice-chat-next-steps-error"
              role="status"
              data-testid="host-root-voice-chat-next-steps-error"
            >
              {t('voiceChat.nextSteps.refreshFailed')}
            </div>
          ) : null}
        </>
      ) : null}
      {presentation === 'sheet' ? null : (
        <div className="root-host-chat-foot-spacer" aria-hidden />
      )}
    </div>
  )

  const threadBody = (
    <>
      {createContext && onOpenCreate
        ? (() => {
            const display = resolveAppDisplay(
              createContext.appId,
              createContext.name,
            )
            return (
              <HostVoiceChatCreateContextBar
                key="host-voice-create-context"
                appName={display.name}
                icon={display.icon}
                onOpenCreate={() => onOpenCreate(createContext.appId)}
              />
            )
          })()
        : null}
      <div className="host-chat-thread-scroll-wrap">
        <div
          ref={listRef}
          className="chat-list host-chat-thread-list"
          data-testid="host-root-voice-chat-thread"
          data-chat-authority="host"
          data-voice-compose="new"
        >
          {threadItems.map(renderThreadItem)}
          {showGreeting && guidance.greetingKey ? (
            <div
              className={
                threadItems.length > 0
                  ? 'host-voice-chat-empty is-after-history'
                  : 'host-voice-chat-empty'
              }
              data-testid="host-root-voice-chat-empty"
            >
              <p
                className="host-voice-chat-empty-greeting"
                data-testid="host-root-voice-chat-greeting"
              >
                {t(guidance.greetingKey)}
              </p>
            </div>
          ) : null}
          {busy && !failure ? (
            <ChatPendingReply
              key={messages.at(-1)?.id ?? 'pending'}
              label={
                replyPhase === 'continuing'
                  ? t('voiceChat.reply.pending.continuing')
                  : t('voiceChat.reply.pending.thinking')
              }
              slowLabel={t('voiceChat.reply.pending.slow')}
              testId="host-root-voice-chat-pending"
            />
          ) : null}
          {failure ? (
            <div
              className="host-chat-thread-empty"
              role="alert"
              data-testid="host-root-voice-chat-error"
              data-voice-chat-reason={failure.reason}
            >
              <p>{needsSetup ? guideBody : failure.message}</p>
              {failure.action === 'retry' ? (
                <button
                  type="button"
                  className="chat-timeline-retry"
                  data-testid="host-root-voice-chat-retry"
                  disabled={busy || routeBlocked}
                  onClick={onRetryReply}
                >
                  {t('voiceChat.reply.retry')}
                </button>
              ) : null}
              {needsSetup && guide && !routeBlocked ? (
                <div className="points-gate-notice-actions">
                  <Button
                    variant="primary"
                    data-testid="host-root-voice-chat-login"
                    onClick={() => onGoSettings?.(guide.page)}
                  >
                    {t(guide.action)}
                  </Button>
                </div>
              ) : null}
              {failure.action === 'quota' ? (
                <PointsGateNotice
                  snapshot={failure.gateSnapshot ?? gate}
                  appId={null}
                  onGoSettings={onGoSettings}
                />
              ) : null}
            </div>
          ) : null}
          <div ref={endRef} aria-hidden />
        </div>
        {showJumpToLatest ? (
          <button
            type="button"
            className="host-chat-scroll-latest"
            data-testid="host-root-voice-chat-jump-latest"
            onClick={() => scrollToLatest('smooth')}
          >
            {t('chat.scroll.toLatest')}
          </button>
        ) : null}
      </div>
      {newChatOpen ? (
        <Modal
          className="decision-surface"
          title={t('voiceChat.newSegment.title')}
          confirmLabel={t('voiceChat.newSegment.confirm')}
          cancelLabel={t('voiceChat.newSegment.cancel')}
          confirmDisabled={busy}
          onConfirm={() => {
            if (isVoiceChatBusy()) return
            // The fresh segment is the page now: follow it even when the
            // reader had scrolled up into older history.
            followingRef.current = true
            startNewVoiceChatSegment()
            setPromptEditApp(null)
            setNewChatOpen(false)
          }}
          onCancel={() => setNewChatOpen(false)}
        >
          <p>{t('voiceChat.newSegment.body')}</p>
        </Modal>
      ) : null}
    </>
  )

  if (presentation === 'sheet') {
    return (
      <div
        className="host-root-voice-chat-sheet host-voice-chat-surface"
        data-testid="host-root-voice-chat-page"
      >
        {threadBody}
        {sheetSlots?.head ? createPortal(headerEnd, sheetSlots.head) : null}
        {sheetSlots?.foot ? createPortal(footNode, sheetSlots.foot) : null}
      </div>
    )
  }

  return (
    <HostChatThreadFrame
      testId="host-root-voice-chat-page"
      threadClassName="host-voice-chat-surface"
      title={t('library.chats.voice')}
      onBack={onBack}
      headerEnd={headerEnd}
      foot={footNode}
    >
      {threadBody}
    </HostChatThreadFrame>
  )
}