import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { ChatMessage, ConversationOrigin, PocketApp } from '../../types'
import { Modal } from '../Modal'
import { ChatDivider } from './ChatSegmentDivider.tsx'
import { useT } from '../../lib/i18n/react'
import { getLocale } from '../../lib/i18n/runtime.ts'
import { readVoiceChatRange } from '../../lib/voiceChat/store.ts'
import { durableTreeIfReady } from '../../lib/durableStore/runtime.ts'
import {
  formatSegmentTime,
  idleGapExceeded,
  lastMessageTime,
  scrollTopAfterPrepend,
} from '../../lib/chatTimeline/gap.ts'
import type { ChatSegmentIndexRow } from '../../lib/chatTimeline/types.ts'

const LOADED_CAP = 3

function findScrollParent(node: HTMLElement | null): HTMLElement | null {
  let cur = node?.parentElement ?? null
  while (cur) {
    const y = getComputedStyle(cur).overflowY
    if (y === 'auto' || y === 'scroll') return cur
    cur = cur.parentElement
  }
  return null
}

function nextOlder(
  rows: ChatSegmentIndexRow[],
  loaded: Record<number, ChatMessage[]>,
): number | null {
  const have = new Set(Object.keys(loaded).map((key) => Number(key)))
  const missing = rows.filter((row) => !have.has(row.startedAt))
  if (!missing.length) return null
  if (!have.size) return missing[missing.length - 1]!.startedAt
  const oldest = Math.min(...have)
  const older = missing.filter((row) => row.startedAt < oldest)
  return older.length ? older[older.length - 1]!.startedAt : null
}

function trimLoaded(
  loaded: Record<number, ChatMessage[]>,
  focus: number,
): Record<number, ChatMessage[]> {
  const next = { ...loaded }
  const ids = () => Object.keys(next).map((key) => Number(key))
  while (ids().length > LOADED_CAP) {
    let drop = ids().find((id) => id !== focus) ?? focus
    let best = Math.abs(drop - focus)
    for (const id of ids()) {
      if (id === focus) continue
      const dist = Math.abs(id - focus)
      if (dist > best) {
        best = dist
        drop = id
      }
    }
    if (drop === focus) break
    delete next[drop]
  }
  return next
}

function ReadOnlyBubbles({ messages }: { messages: ChatMessage[] }) {
  return messages.map((message) => (
    <div
      key={message.id}
      className={`bubble ${message.role === 'user' ? 'bubble-user' : 'bubble-assistant'}`}
      data-message-id={message.id}
    >
      <div className="bubble-body">{message.content}</div>
    </div>
  ))
}

/**
 * 从首页对话来的创作：先是一块可展开的首页原话（只读，按交接时的时间区间取），
 * 再接「以下开始创作」分隔线。原话不复制进应用，每次按区间从首页读。
 */
function HomeOriginBlock({ origin }: { origin: ConversationOrigin }) {
  const tr = useT()
  const [open, setOpen] = useState(false)
  const fromAt = origin.fromAt
  const handoffAt = origin.handoffAt
  const messages = useMemo(
    () => (fromAt == null ? [] : readVoiceChatRange(fromAt, handoffAt) ?? null),
    [fromAt, handoffAt],
  )
  return (
    <div className="chat-origin" data-testid="chat-origin">
      {messages === null ? (
        <p className="chat-origin-cleared" data-testid="chat-origin-cleared">
          {tr('chat.origin.cleared')}
        </p>
      ) : messages.length > 0 ? (
        <>
          <button
            type="button"
            className="chat-origin-toggle"
            data-testid="chat-origin-toggle"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="chat-origin-toggle-title">{tr('chat.origin.title')}</span>
            <span className="chat-origin-toggle-hint">
              {open
                ? tr('chat.origin.toggleClose')
                : tr('chat.origin.toggleOpen', { count: messages.length })}
            </span>
          </button>
          {open ? (
            <div className="chat-origin-body">
              <ReadOnlyBubbles messages={messages} />
            </div>
          ) : null}
        </>
      ) : null}
      <ChatDivider
        label={tr('chat.segment.handoffBelow')}
        marker="handoff"
        testId="chat-handoff-divider"
      />
    </div>
  )
}

function ArchivedConversation({ appId, row }: {
  appId: string
  row: ChatSegmentIndexRow
}) {
  const tr = useT()
  const [expanded, setExpanded] = useState(false)
  const [modal, setModal] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const visible = expanded || modal
  useEffect(() => {
    if (!visible) {
      setMessages(undefined)
      setFailed(false)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const tree = await durableTreeIfReady(true)
        if (!tree) throw new Error('store')
        const result = await tree.readChatSegment(appId, row.startedAt)
        if (!cancelled) setMessages(result)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    return () => { cancelled = true }
  }, [appId, row.startedAt, visible, attempt])

  const time = formatSegmentTime(row.startedAt, getLocale())
  const body = failed ? (
    <div className="chat-timeline-error">
      {tr('chat.timeline.readFailed')}
      <button type="button" className="chat-timeline-retry" onClick={() => {
        setFailed(false)
        setAttempt(n => n + 1)
      }}>{tr('chat.timeline.retry')}</button>
    </div>
  ) : messages ? <ReadOnlyBubbles messages={messages} /> : <progress />
  return (
    <section className="studio-archive">
      <div className="studio-archive-head">
        <button type="button" className="chat-timeline-row" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          <span>{time} · {tr(expanded ? 'studio.createIm.collapseMessage' : 'studio.createIm.expandMessage')}</span>
          <span>{row.firstLine}</span>
        </button>
        <button type="button" className="studio-im-toggle" onClick={() => setModal(true)}>
          {tr('studio.preview.openApp')}
        </button>
      </div>
      {expanded && <div className="studio-archive-content">{body}</div>}
      {modal && (
        <Modal className="studio-im-process-modal" title={time} showCancel={false} confirmLabel={tr('chrome.common.close')}
          onConfirm={() => setModal(false)} onCancel={() => setModal(false)}>
          <div className="studio-archive-content">{body}</div>
        </Modal>
      )}
    </section>
  )
}

export function ChatTimelineSlot({
  app,
  foldArchives,
  children,
}: {
  app?: PocketApp
  foldArchives?: boolean
  children: ReactNode
}) {
  if (!app) return <>{children}</>
  return <ChatTimelineFrame key={app.id} app={app} foldArchives={foldArchives}>{children}</ChatTimelineFrame>
}

export function ChatTimelineFrame({
  app,
  foldArchives,
  children,
}: {
  app: PocketApp
  foldArchives?: boolean
  children: ReactNode
}) {
  const tr = useT()
  const rootRef = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState<ChatSegmentIndexRow[]>([])
  const [loaded, setLoaded] = useState<Record<number, ChatMessage[]>>({})
  const [readError, setReadError] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const loadingRef = useRef(false)
  const adjustRef = useRef<{
    scroller: HTMLElement
    prevHeight: number
    prevTop: number
  } | null>(null)
  const jumpRef = useRef<number | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  const [retryIndex, setRetryIndex] = useState(0)
  useEffect(() => {
    let cancel = false
    setLoaded({})
    setReadError(false)
    void (async () => {
      try {
        const tree = await durableTreeIfReady(true)
        if (cancel) return
        if (!tree) {
          if (foldArchives) setReadError(true)
          return
        }
        const index = await tree.listChatSegmentIndex(app)
        if (!cancel) setRows(index)
      } catch {
        if (!cancel) setReadError(true)
      }
    })()
    return () => {
      cancel = true
    }
  }, [app.id, app.chatSegments, retryIndex, foldArchives])

  const loadOne = async (startedAt: number) => {
    if (loadingRef.current || loaded[startedAt]) return
    loadingRef.current = true
    const scroller = findScrollParent(rootRef.current)
    if (scroller) {
      adjustRef.current = {
        scroller,
        prevHeight: scroller.scrollHeight,
        prevTop: scroller.scrollTop,
      }
    }
    try {
      const tree = await durableTreeIfReady(true)
      if (!tree) throw new Error('store')
      const messages = await tree.readChatSegment(app.id, startedAt)
      setLoaded((prev) => trimLoaded({ ...prev, [startedAt]: messages }, startedAt))
      setReadError(false)
    } catch {
      adjustRef.current = null
      setReadError(true)
    } finally {
      loadingRef.current = false
    }
  }

  useEffect(() => {
    if (foldArchives || app.messages.length || !rows.length) return
    const latest = rows[rows.length - 1]!
    if (loaded[latest.startedAt]) return
    void loadOne(latest.startedAt)
    // load the stretch that was just cut so it stays above the divider
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.messages.length, rows, app.id, foldArchives])

  useEffect(() => {
    if (foldArchives) return
    const scroller = findScrollParent(rootRef.current)
    if (!scroller) return
    const onScroll = () => {
      if (scroller.scrollTop > 80) return
      const startedAt = nextOlder(rows, loaded)
      if (startedAt == null) return
      void loadOne(startedAt)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [rows, loaded, app.id, foldArchives])

  useLayoutEffect(() => {
    const pending = adjustRef.current
    if (pending) {
      adjustRef.current = null
      pending.scroller.scrollTop = scrollTopAfterPrepend(
        pending.prevHeight,
        pending.prevTop,
        pending.scroller.scrollHeight,
      )
    }
    const jump = jumpRef.current
    if (jump == null) return
    const node = rootRef.current?.querySelector(
      `[data-segment-start="${jump}"]`,
    )
    if (!(node instanceof HTMLElement)) return
    jumpRef.current = null
    node.scrollIntoView({ block: 'start', inline: 'nearest' })
  }, [loaded])

  const liveStart = (() => {
    for (const message of app.messages) {
      if (message.createdAt > 0) return message.createdAt
    }
    return null
  })()
  const showTail = idleGapExceeded(lastMessageTime(app.messages), now)
  const ordered = Object.keys(loaded)
    .map((key) => Number(key))
    .sort((a, b) => a - b)

  return (
    <div ref={rootRef} className="chat-timeline">
      {foldArchives ? rows.map(row => (
        <ArchivedConversation key={row.startedAt} appId={app.id} row={row} />
      )) : rows.length ? (
        <button
          type="button"
          className="chat-timeline-earlier"
          data-testid="chat-timeline-earlier"
          onClick={() => setListOpen(true)}
        >
          {tr('chat.timeline.earlier')}
        </button>
      ) : null}
      {readError ? (
        <div className="chat-timeline-error">
          <span>{tr('chat.timeline.readFailed')}</span>
          <button
            type="button"
            className="chat-timeline-retry"
            onClick={() => {
              setReadError(false)
              if (foldArchives) {
                setRetryIndex(n => n + 1)
                return
              }
              const target = nextOlder(rows, loaded) ?? rows[rows.length - 1]?.startedAt
              if (target != null) void loadOne(target)
            }}
          >
            {tr('chat.timeline.retry')}
          </button>
        </div>
      ) : null}
      {app.conversationOrigin?.source === 'home' ? (
        <HomeOriginBlock origin={app.conversationOrigin} />
      ) : null}
      {ordered.map((startedAt, index) => (
        <div key={startedAt} className="chat-timeline-segment">
          {index > 0 ? (
            <ChatDivider
              label={tr('chat.segment.newBelow')}
              at={startedAt}
              marker={String(startedAt)}
              testId="chat-segment-line"
            />
          ) : null}
          <ReadOnlyBubbles messages={loaded[startedAt] || []} />
        </div>
      ))}
      {(foldArchives ? rows.length : ordered.length) > 0 && (liveStart || !app.messages.length) ? (
        <ChatDivider
          label={tr('chat.segment.newBelow')}
          at={liveStart || app.updatedAt || now}
          marker="live"
          testId="chat-segment-line"
        />
      ) : null}
      {children}
      {showTail ? (
        <ChatDivider
          label={tr('chat.segment.newBelow')}
          at={now}
          marker="tail"
          testId="chat-segment-tail"
        />
      ) : null}
      {listOpen ? (
        <Modal
          title={tr('chat.timeline.earlier')}
          showCancel
          onCancel={() => setListOpen(false)}
        >
          {rows.length ? (
            <div className="chat-timeline-list">
              {[...rows].reverse().map((row) => (
                <button
                  key={row.startedAt}
                  type="button"
                  className="chat-timeline-row"
                  onClick={() => {
                    setListOpen(false)
                    jumpRef.current = row.startedAt
                    void loadOne(row.startedAt)
                  }}
                >
                  <span>{formatSegmentTime(row.startedAt, getLocale())}</span>
                  <span>{row.firstLine}</span>
                </button>
              ))}
            </div>
          ) : (
            <p>{tr('chat.timeline.empty')}</p>
          )}
        </Modal>
      ) : null}
    </div>
  )
}
