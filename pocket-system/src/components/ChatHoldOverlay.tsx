import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useT } from '../lib/i18n/react'
import {
  armChatHold,
  beginChatHoldPress,
  chatHoldShouldCancelBeforeArm,
  CHAT_HOLD_MS,
  initialChatHoldState,
  moveChatHold,
  resolveChatHoldRelease,
  type ChatHoldTarget,
} from '../lib/mobile/chatHoldGesture.ts'
import {
  chatHoldEndListen,
  chatHoldOpenTarget,
  chatHoldStartListen,
} from '../lib/mobile/chatHoldHost.ts'
import { isDockHoldSessionOpen } from '../lib/launcher/dockHoldSession.ts'
import {
  armHomeHoldSnap,
  beginHomeHoldSink,
  cancelHomeHoldSink,
  commitHomeHoldSink,
} from '../lib/mobile/homeHoldSinkMotion.ts'
import {
  publishChatHoldUi,
  readChatHoldUi,
  resetChatHoldUi,
  subscribeChatHoldUi,
} from '../lib/mobile/chatHoldUi.ts'

/** After a hold armed, suppress the synthetic click that would open/run. */
let suppressClickUntil = 0

const CHAT_HOLD_DROP_SEL =
  '[data-testid="chat-hold-input-hit"], .host-chat-composer, .studio-composer-bar'

export function chatHoldConsumeClick(): boolean {
  if (Date.now() > suppressClickUntil) return false
  suppressClickUntil = 0
  return true
}

function pointerOnBottomInput(
  event: PointerEvent | ReactPointerEvent,
): boolean {
  const raw = event.target
  const el =
    raw instanceof Element
      ? raw
      : raw instanceof Node
        ? raw.parentElement
        : null
  return Boolean(
    el?.closest('.home-chat-dock, [data-testid="root-host-chat-composer"]'),
  )
}

function chatHoldDropElement(): Element | null {
  const nodes = document.querySelectorAll(CHAT_HOLD_DROP_SEL)
  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes.item(i)
    if (!el) continue
    // Underlay mirrors the page while home is thinning — skip that copy.
    if (el.closest('[data-testid="home-hold-under"]')) continue
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) return el
  }
  return null
}

/**
 * Start a hold-to-chat gesture from a pointerdown on blank strip / menu / app.
 * Returns true if the gesture was claimed.
 */
export function startChatHoldFromPointer(
  event: PointerEvent | ReactPointerEvent,
  target: ChatHoldTarget,
): boolean {
  if (event.button !== 0) return false
  const cur = readChatHoldUi()
  if (cur.phase !== 'idle') return false
  const x = event.clientX
  const y = event.clientY
  const next = beginChatHoldPress(
    event.pointerId,
    x,
    y,
    target,
    pointerOnBottomInput(event),
  )
  publishChatHoldUi(next)
  beginHomeHoldSink()
  const pointerId = event.pointerId
  const holdTimer = window.setTimeout(() => {
    const live = readChatHoldUi()
    if (live.phase !== 'pressing' || live.pointerId !== pointerId) return
    const armed = armChatHold(live)
    publishChatHoldUi(armed)
    suppressClickUntil = Date.now() + 800
    armHomeHoldSnap()
    const opened = armed.target ? chatHoldOpenTarget(armed.target) : false
    if (opened) {
      commitHomeHoldSink(armed.target)
      if (
        armed.phase === 'voice_armed' &&
        armed.target &&
        !isDockHoldSessionOpen()
      ) {
        chatHoldStartListen(armed.target)
      }
    } else cancelHomeHoldSink()
  }, CHAT_HOLD_MS)

  const onMove = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    const live = readChatHoldUi()
    if (live.phase === 'pressing') {
      if (chatHoldShouldCancelBeforeArm(live, ev.clientX, ev.clientY)) {
        window.clearTimeout(holdTimer)
        detach()
        resetChatHoldUi()
        cancelHomeHoldSink()
      }
      return
    }
    if (
      live.phase === 'armed' ||
      live.phase === 'dragging' ||
      live.phase === 'voice_armed'
    ) {
      const hitEl = chatHoldDropElement()
      const rect = hitEl?.getBoundingClientRect() ?? null
      const moved = moveChatHold(live, ev.clientX, ev.clientY, rect)
      publishChatHoldUi(moved)
      if (
        moved.phase === 'voice_armed' &&
        live.phase !== 'voice_armed' &&
        moved.target &&
        !isDockHoldSessionOpen()
      ) {
        chatHoldStartListen(moved.target)
      }
    }
  }

  const finish = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    window.clearTimeout(holdTimer)
    detach()
    const live = readChatHoldUi()
    const pressing = live.phase === 'pressing'
    const result = resolveChatHoldRelease(live)
    resetChatHoldUi()
    if (pressing) cancelHomeHoldSink()
    if (live.target && isDockHoldSessionOpen()) {
      chatHoldEndListen(live.target)
      return
    }
    if (result.action === 'cancel') return
    if (result.action === 'open_only') {
      // Target already opened at arm time.
      return
    }
    if (result.action === 'open_voice') return
  }

  const detach = () => {
    window.removeEventListener('pointermove', onMove, true)
    window.removeEventListener('pointerup', finish, true)
    window.removeEventListener('pointercancel', onCancel, true)
  }

  const onCancel = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    window.clearTimeout(holdTimer)
    detach()
    const live = readChatHoldUi()
    if (live.target && live.phase !== 'pressing' && live.phase !== 'idle') {
      chatHoldEndListen(live.target)
    }
    resetChatHoldUi()
    cancelHomeHoldSink()
  }

  window.addEventListener('pointermove', onMove, true)
  window.addEventListener('pointerup', finish, true)
  window.addEventListener('pointercancel', onCancel, true)
  return true
}

/**
 * Bottom tip only (no full-screen dim). Drop target is the opened page's
 * real composer; we mark it for e2e + arm chrome while the tip is up.
 */
export function ChatHoldOverlay() {
  const t = useT()
  const state = useSyncExternalStore(
    subscribeChatHoldUi,
    readChatHoldUi,
    initialChatHoldState,
  )
  const tipRef = useRef<HTMLDivElement>(null)
  const markedRef = useRef<HTMLElement | null>(null)
  const visible =
    state.phase === 'armed' ||
    state.phase === 'dragging' ||
    state.phase === 'voice_armed'
  const armed = state.phase === 'voice_armed'
  const showDragTip = state.phase === 'armed' || state.phase === 'dragging'

  useEffect(() => {
    if (!visible) return
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') resetChatHoldUi()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible])

  useLayoutEffect(() => {
    const clearMarked = () => {
      const prev = markedRef.current
      if (!prev) return
      if (prev.hasAttribute('data-chat-hold-hit-bound')) {
        prev.removeAttribute('data-chat-hold-hit-bound')
        prev.removeAttribute('data-testid')
      }
      prev.classList.remove('chat-hold-drop', 'is-armed')
      markedRef.current = null
    }
    if (!visible) {
      clearMarked()
      return
    }
    let raf = 0
    const started = performance.now()
    const bind = () => {
      const el = chatHoldDropElement() as HTMLElement | null
      if (!el) {
        if (performance.now() - started < 2000) raf = requestAnimationFrame(bind)
        return
      }
      if (markedRef.current && markedRef.current !== el) clearMarked()
      if (!el.hasAttribute('data-chat-hold-hit-bound')) {
        el.setAttribute('data-chat-hold-hit-bound', '1')
        el.setAttribute('data-testid', 'chat-hold-input-hit')
      }
      el.classList.add('chat-hold-drop')
      el.classList.toggle('is-armed', armed)
      markedRef.current = el
    }
    bind()
    return () => {
      cancelAnimationFrame(raf)
      clearMarked()
    }
  }, [visible, armed])

  if (!showDragTip) return null

  return (
    <div
      className="chat-hold-overlay"
      data-testid="chat-hold-overlay"
      aria-live="polite"
    >
      <div ref={tipRef} className="chat-hold-overlay-tip">
        <p className="chat-hold-overlay-hint">{t('chrome.chatHold.dragHint')}</p>
      </div>
    </div>
  )
}
