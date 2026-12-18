import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import {
  HostChatThreadFrame,
  type HostChatSendPayload,
} from '../../components/HostChatThreadFrame'
import { registerHostChatComposerBridge } from '../../lib/mobile/hostChatComposerBridge.ts'
import { clearHostChatDraft } from '../../lib/mobile/hostChatDraft.ts'
import { useT } from '../../lib/i18n/react'
import {
  askNodeScopeChat,
  ensureNodeScopeChat,
  loadNodeScopeHistory,
  pollNodeScopeTurn,
  type NodeHistoryMessage,
  type NodeScopeChatRef,
} from '../../lib/mobile/nodeScopeChat.ts'
import {
  formatSegmentTime,
  idleGapExceeded,
} from '../../lib/chatTimeline/gap.ts'
import { getLocale } from '../../lib/i18n/runtime.ts'
import { Modal } from '../../components/Modal'
import {
  readSvChatScope,
  subscribeSvChatScope,
} from '../../lib/mobile/svChatScope.ts'
import { ChatBubble } from '../../components/chat/ChatBubble'
import {
  chatBubbleStampText,
  useChatBubbleStamp,
} from '../../components/chat/ChatBubbleStamp'
import { ChatBubbleFeedbackRow } from '../../components/chat/ChatBubbleFeedbackRow'
import {
  questionBefore,
  requestReplyDislikeFeedback,
  requestReplyReportFeedback,
} from '../../lib/diagnostics/replyFeedback'
import { sendReplyHelpful } from '../../lib/diagnostics/replyReaction'
type NodeTurn = {
  id: string
  role: 'user' | 'assistant' | 'status' | 'error'
  content: string
  createdAt: number
}

function nodeRefFromScope(
  scope: NonNullable<ReturnType<typeof readSvChatScope>>,
): NodeScopeChatRef | null {
  const peerOrigin = String(scope.peerOrigin || '').trim()
  const spaceId = String(scope.spaceId || '').trim()
  const bindKey = String(scope.scopeKey || '').trim()
  if (!peerOrigin || !spaceId || !bindKey) return null
  return {
    peerOrigin,
    spaceId,
    bindKey,
    spacePath: scope.spacePath,
    title: scope.title,
    ...(scope.workspaceSlot
      ? { slot: scope.workspaceSlot }
      : {}),
  }
}

export function VoiceChatPage({
  onBack,
  presentation = 'page',
}: {
  onBack: () => void
  presentation?: 'page' | 'sheet'
}) {
  const t = useT()
  const stamp = useChatBubbleStamp()
  const svScope = useSyncExternalStore(
    subscribeSvChatScope,
    readSvChatScope,
    () => null,
  )
  const nodeRef = svScope ? nodeRefFromScope(svScope) : null
  const [nodeSessionId, setNodeSessionId] = useState('')
  const [nodeCwd, setNodeCwd] = useState('')
  const [nodeError, setNodeError] = useState('')
  const [nodeTurns, setNodeTurns] = useState<NodeTurn[]>([])
  const [history, setHistory] = useState<NodeHistoryMessage[]>([])
  const [nextBefore, setNextBefore] = useState<number | null>(null)
  const [historyError, setHistoryError] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const loadingOlder = useRef(false)
  const prependRef = useRef<{ height: number; top: number } | null>(null)
  const skipStickRef = useRef(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (skipStickRef.current) {
      skipStickRef.current = false
      return
    }
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [nodeTurns.length, history.length])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  const reloadHistory = async (before?: number | null) => {
    if (!nodeRef) return
    const page = await loadNodeScopeHistory(nodeRef, before)
    if (!page.ok) {
      setHistoryError(true)
      return
    }
    setHistoryError(false)
    if (page.sessionId) setNodeSessionId(page.sessionId)
    if (before == null) {
      setHistory(page.messages)
    } else {
      setHistory((prev) => {
        const seen = new Set(prev.map((row) => row.id))
        const older = page.messages.filter((row) => !seen.has(row.id))
        if (!older.length) return prev
        const el = listRef.current
        if (el) prependRef.current = { height: el.scrollHeight, top: el.scrollTop }
        skipStickRef.current = true
        return [...older, ...prev]
      })
    }
    setNextBefore(page.nextBefore)
  }

  useEffect(() => {
    if (!nodeRef || !nodeSessionId) return
    let cancelled = false
    void loadNodeScopeHistory(nodeRef).then((page) => {
      if (cancelled) return
      if (!page.ok) {
        setHistoryError(true)
        return
      }
      setHistoryError(false)
      setHistory(page.messages)
      setNextBefore(page.nextBefore)
    })
    return () => {
      cancelled = true
    }
  }, [nodeRef?.peerOrigin, nodeRef?.spaceId, nodeRef?.bindKey, nodeSessionId])

  useLayoutEffect(() => {
    const pending = prependRef.current
    const el = listRef.current
    if (!pending || !el) return
    prependRef.current = null
    el.scrollTop = pending.top + (el.scrollHeight - pending.height)
  }, [history])

  useEffect(() => {
    if (!nodeRef) {
      setNodeSessionId('')
      setNodeCwd('')
      setNodeError(svScope ? t('chrome.chatHold.scopeMissingIds') : '')
      return
    }
    let cancelled = false
    void ensureNodeScopeChat(nodeRef)
      .catch((err: unknown) => ({
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      }))
      .then((ensured) => {
        if (cancelled) return
        if (ensured.ok === false) {
          setNodeError(ensured.error)
          setNodeSessionId('')
          setNodeCwd('')
          return
        }
        setNodeError('')
        setNodeSessionId(ensured.sessionId)
        setNodeCwd(ensured.cwd)
      })
    return () => {
      cancelled = true
    }
  }, [
    nodeRef?.peerOrigin,
    nodeRef?.spaceId,
    nodeRef?.bindKey,
    nodeRef?.slot,
    svScope,
  ])

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [])

  const sendNode = async (text: string) => {
    if (!nodeRef) return
    setBusy(true)
    setNodeTurns((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        content: text,
        createdAt: Date.now(),
      },
      {
        id: `s-${Date.now()}`,
        role: 'status',
        content: '…',
        createdAt: Date.now(),
      },
    ])
    const asked = await askNodeScopeChat(nodeRef, text).catch((err: unknown) => ({
      ok: false as const,
      error: err instanceof Error ? err.message : String(err),
    }))
    if (asked.ok === false) {
      setBusy(false)
      setNodeError(asked.error)
      setNodeTurns((prev) => {
        const base =
          prev[prev.length - 1]?.role === 'status' ? prev.slice(0, -1) : prev
        return [
          ...base,
          {
            id: `e-${Date.now()}`,
            role: 'error',
            content: asked.error,
            createdAt: Date.now(),
          },
        ]
      })
      return
    }
    if (asked.sessionId) setNodeSessionId(asked.sessionId)
    if (pollRef.current) clearInterval(pollRef.current)
    const turnId = asked.turnId
    let pollBusy = false
    const pollStarted = Date.now()
    const POLL_MAX_MS = 90_000
    pollRef.current = setInterval(async () => {
      if (Date.now() - pollStarted > POLL_MAX_MS) {
        setBusy(false)
        setNodeError('poll_timeout')
        if (pollRef.current) clearInterval(pollRef.current)
        return
      }
      if (pollBusy) return
      pollBusy = true
      const snap = await pollNodeScopeTurn(nodeRef, turnId)
        .catch((err: unknown) => ({
          ok: false as const,
          error: err instanceof Error ? err.message : String(err),
          status: undefined,
          text: undefined,
          sessionId: undefined,
        }))
        .finally(() => {
          pollBusy = false
        })
      if (!snap.ok) {
        setNodeError(snap.error || 'poll_failed')
        setBusy(false)
        if (pollRef.current) clearInterval(pollRef.current)
        return
      }
      if (snap.sessionId) setNodeSessionId(snap.sessionId)
      if (snap.status === 'done') {
        setBusy(false)
        if (pollRef.current) clearInterval(pollRef.current)
        if (!snap.text) return
        const page = await loadNodeScopeHistory(nodeRef)
        if (page.ok) {
          setHistoryError(false)
          setHistory(page.messages)
          setNextBefore(page.nextBefore)
          setNodeTurns([])
          return
        }
        setHistoryError(true)
        setNodeTurns((prev) => {
          const base =
            prev[prev.length - 1]?.role === 'status'
              ? prev.slice(0, -1)
              : prev
          return [
            ...base,
            {
              id: `a-${turnId}`,
              role: 'assistant',
              content: snap.text || '',
              createdAt: Date.now(),
            },
          ]
        })
        return
      }
      if (snap.status === 'error') {
        setBusy(false)
        if (pollRef.current) clearInterval(pollRef.current)
        setNodeError(snap.error || 'turn_error')
        setNodeTurns((prev) => {
          const base =
            prev[prev.length - 1]?.role === 'status'
              ? prev.slice(0, -1)
              : prev
          return [
            ...base,
            {
              id: `e-${turnId}`,
              role: 'error',
              content: snap.error || 'turn_error',
              createdAt: Date.now(),
            },
          ]
        })
      }
    }, 1200)
  }

  const send = useCallback(
    (payload: HostChatSendPayload) => {
      const text = payload.text.trim()
      if (!nodeRef || !text) return
      clearHostChatDraft()
      void sendNode(text)
    },
    [nodeRef],
  )

  useEffect(() => {
    registerHostChatComposerBridge({
      send,
      busy: busy || !nodeRef,
      blocked: false,
      allowMedia: false,
    })
    return () => registerHostChatComposerBridge(null)
  }, [busy, nodeRef, send])

  const title = svScope?.title?.trim() || t('chrome.chatPage.chats')
  const displayMessages = nodeRef
    ? nodeTurns.map((row) => ({
        id: row.id,
        role: (row.role === 'user' ? 'user' : 'assistant') as
          | 'user'
          | 'assistant',
        kind:
          row.role === 'status'
            ? ('status' as const)
            : row.role === 'error'
              ? ('chat' as const)
              : ('chat' as const),
        content: row.content,
        createdAt: row.createdAt,
      }))
    : []

  const threadBody = (
      <div
        ref={listRef}
        className="chat-list host-chat-thread-list"
        data-testid="voice-chat-thread"
        data-node-session-id={nodeSessionId || undefined}
        data-node-bind-key={nodeRef?.bindKey || undefined}
        data-node-cwd={nodeCwd || undefined}
        data-chat-authority="node"
        data-speak-rewrite="0"
        onScroll={() => {
          const el = listRef.current
          if (!el || !nodeRef || !nextBefore || loadingOlder.current) return
          if (el.scrollTop > 80) return
          loadingOlder.current = true
          void reloadHistory(nextBefore).finally(() => {
            loadingOlder.current = false
          })
        }}
      >
        {history.length || nextBefore ? (
          <button
            type="button"
            className="chat-timeline-earlier"
            data-testid="voice-chat-earlier"
            onClick={() => setListOpen(true)}
          >
            {t('chat.timeline.earlier')}
          </button>
        ) : null}
        {historyError ? (
          <p className="host-chat-thread-empty" role="alert">
            {t('chat.timeline.readFailed')}
            <button
              type="button"
              className="chat-timeline-retry"
              data-testid="voice-chat-history-retry"
              onClick={() => {
                void reloadHistory()
              }}
            >
              {t('chat.timeline.retry')}
            </button>
          </p>
        ) : null}
        {nodeError ? (
          <p className="host-chat-thread-empty" role="alert">
            {nodeError === 'menu_compact_unavailable' ? t('chat.timeline.sendFailed') : nodeError}
          </p>
        ) : null}
        {history.map((row, index) => {
          const currentStart = history.reduce(
            (at, item, itemIndex) => (item.segmentStart ? itemIndex : at),
            0,
          )
          const inCurrent = index >= currentStart
          return (
            <div key={row.id} className="chat-timeline-segment">
              {row.segmentStart ? (
                <div
                  className="chat-segment-line"
                  data-segment-start={String(row.createdAt)}
                  data-testid="voice-chat-segment"
                  role="separator"
                >
                  <span>{formatSegmentTime(row.createdAt, getLocale())}</span>
                </div>
              ) : null}
              {inCurrent ? (
                <ChatBubble
                  message={{
                    id: row.id,
                    role: row.role,
                    kind: 'chat',
                    content: row.content,
                    createdAt: row.createdAt,
                  }}
                  body={row.content.trim()}
                  fold={false}
                  stampText={chatBubbleStampText({
                    id: row.id,
                    role: row.role,
                    kind: 'chat',
                    content: row.content,
                    createdAt: row.createdAt,
                  })}
                  stampOpen={stamp.isOpen(row.id)}
                  onBubbleClick={(event) => stamp.onBubbleClick(row.id, event)}
                  aigc={row.role === 'assistant'}
                  footer={
                    row.role !== 'user' && stamp.isOpen(row.id) ? (
                      <ChatBubbleFeedbackRow
                        copyText={row.content}
                        onHelpful={() =>
                          sendReplyHelpful({
                            reply: row.content,
                            surface: 'voice',
                          })
                        }
                        onDislike={() =>
                          requestReplyDislikeFeedback({
                            reply: row.content,
                            question: questionBefore(history, index),
                            sessionId: nodeSessionId || undefined,
                          })
                        }
                        onReport={() =>
                          requestReplyReportFeedback({
                            reply: row.content,
                            question: questionBefore(history, index),
                            sessionId: nodeSessionId || undefined,
                          })
                        }
                      />
                    ) : null
                  }
                />
              ) : (
                <div className={`bubble bubble-${row.role}`}>
                  <div className="bubble-body">{row.content}</div>
                </div>
              )}
            </div>
          )
        })}
        {history.length &&
        idleGapExceeded(history[history.length - 1]?.createdAt ?? null, now) &&
        !busy ? (
          <div
            className="chat-segment-line"
            data-segment-start="tail"
            data-testid="voice-chat-segment-tail"
            role="separator"
          >
            <span>{formatSegmentTime(now, getLocale())}</span>
          </div>
        ) : null}
        {displayMessages.length === 0 && history.length === 0 && !nodeError && !historyError ? (
          <p className="host-chat-thread-empty">
            {t('library.chats.voice.threadEmpty')}
          </p>
        ) : (
          displayMessages.map((m, index) => {
            const body = m.content.trim()
            const showFeedback =
              m.role !== 'user' && m.kind !== 'status' && stamp.isOpen(m.id)
            return (
                <ChatBubble
                  key={m.id}
                  message={m}
                  body={body}
                  markdown={m.role !== 'user'}
                  fold={false}
                  stampText={chatBubbleStampText(m)}
                stampOpen={stamp.isOpen(m.id)}
                onBubbleClick={(event) => stamp.onBubbleClick(m.id, event)}
                aigc={m.role === 'assistant' && m.kind !== 'status'}
                footer={
                  showFeedback ? (
                    <ChatBubbleFeedbackRow
                      copyText={m.content}
                      onHelpful={() =>
                        sendReplyHelpful({ reply: m.content, surface: 'voice' })
                      }
                      onDislike={() =>
                        requestReplyDislikeFeedback({
                          reply: m.content,
                          question: questionBefore(displayMessages, index),
                          sessionId: nodeSessionId || undefined,
                        })
                      }
                      onReport={() =>
                        requestReplyReportFeedback({
                          reply: m.content,
                          question: questionBefore(displayMessages, index),
                          sessionId: nodeSessionId || undefined,
                        })
                      }
                    />
                  ) : null
                }
              />
            )
          })
        )}
        <div ref={endRef} />
        {listOpen ? (
          <Modal
            title={t('chat.timeline.earlier')}
            showCancel
            onCancel={() => setListOpen(false)}
          >
            {history.some((row) => row.segmentStart) || history.length ? (
              <div className="chat-timeline-list">
                {history
                  .filter((row, index) => index === 0 || row.segmentStart)
                  .map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      className="chat-timeline-row"
                      onClick={() => {
                        setListOpen(false)
                        const node = listRef.current?.querySelector(
                          `[data-segment-start="${row.createdAt}"]`,
                        )
                        if (node instanceof HTMLElement) {
                          node.scrollIntoView({ block: 'start', inline: 'nearest' })
                        }
                      }}
                    >
                      <span>{formatSegmentTime(row.createdAt, getLocale())}</span>
                      <span>{row.content.slice(0, 80)}</span>
                    </button>
                  ))}
              </div>
            ) : (
              <p>{t('chat.timeline.empty')}</p>
            )}
          </Modal>
        ) : null}
      </div>
  )

  if (presentation === 'sheet') {
    return (
      <div
        className="voice-chat-sheet"
        data-testid="voice-chat-page"
        data-sv-scope={svScope?.scopeKey || undefined}
        data-sv-cwd={nodeCwd || svScope?.spacePath || undefined}
      >
        <div className="host-chat-thread-scroll-wrap">{threadBody}</div>
      </div>
    )
  }

  return (
    <HostChatThreadFrame
      testId="voice-chat-page"
      title={title}
      onBack={onBack}
      dataSvScope={svScope?.scopeKey || undefined}
      dataSvCwd={nodeCwd || svScope?.spacePath || undefined}
      foot={<div className="root-host-chat-foot-spacer" aria-hidden />}
    >
      {threadBody}
    </HostChatThreadFrame>
  )
}
