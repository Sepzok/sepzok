import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import {
  bindPopstate,
  dismissPocketView,
  isPocketHistoryTop,
  pushPocketView,
} from '../../../lib/navHistory'
import { captureBackTrace, type ZaogetBackWindow } from '../../../lib/backTrace'
import { reportShellDebug } from '../../../lib/diagnostics/shellDebug'
import {
  expandHudToChat,
  initialStudioPanelState,
  openAskHud,
  openChat,
  openSimpleHud,
  shrinkToHud,
  stowPanel,
  type StudioIntent,
  type StudioPanelState,
} from '../../../lib/studioPanel'
import {
  isTechnicalChatEnabled,
  subscribeTechnicalChat,
} from '../../../lib/llm/technicalChatDisplay.ts'
import type { MessageDetail } from '../studioChatHelpers'
import type { PocketApp } from '../../../types'

export function useStudioPanel({
  app,
  sessionActive,
  initialOpenChat,
  initialIntent,
  technicalChat,
  setTechnicalChat,
  messageDetail,
  diagnosticOpen,
  repairOpen,
  newChatConfirmOpen,
}: {
  app: PocketApp
  sessionActive: boolean
  initialOpenChat: boolean
  initialIntent?: StudioIntent
  technicalChat: boolean
  setTechnicalChat: Dispatch<SetStateAction<boolean>>
  messageDetail: MessageDetail | null
  diagnosticOpen: boolean
  repairOpen: boolean
  newChatConfirmOpen: boolean
}) {
  const [panelState, setPanelState] = useState<StudioPanelState>(() =>
    initialStudioPanelState(app.messages.length > 0, {
      openChat: initialOpenChat,
      simpleMode: !isTechnicalChatEnabled(),
      intent: initialIntent,
    }),
  )
  const [dockInset, setDockInset] = useState(0)
  const modifyBtnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const chatOpen = panelState.panel === 'chat'
  const showCompact = panelState.panel === 'hud'
  const panelOpen = panelState.panel !== 'stowed'
  const ignoreChatPopRef = useRef(false)
  const chatOpenRef = useRef(chatOpen)
  const panelStateRef = useRef(panelState)
  /** True while user is in modify/conversation mode (pin against auto-collapse). */
  const userPinnedChatRef = useRef(
    initialOpenChat || app.messages.length === 0,
  )
  chatOpenRef.current = chatOpen
  panelStateRef.current = panelState
  const dismissChatHistory = useCallback(() => {
    if (isPocketHistoryTop('studio-chat')) {
      ignoreChatPopRef.current = true
      dismissPocketView('studio-chat', 'studio')
    }
  }, [])

  const ensureChatHistory = useCallback(() => {
    if (!isPocketHistoryTop('studio-chat')) {
      pushPocketView('studio-chat')
    }
  }, [])

  /** Conversational dialog → read-only HUD. */
  const shrinkPanelToHud = useCallback(() => {
    userPinnedChatRef.current = false
    setPanelState((prev) => shrinkToHud(prev))
    dismissChatHistory()
  }, [dismissChatHistory])

  /** Current surface → stowed into the modify button. */
  const stowCurrentPanel = useCallback((animate = false) => {
    const prev = panelStateRef.current
    if (prev.panel === 'stowed') return
    const fromEl = panelRef.current
    const btn = modifyBtnRef.current
    if (animate && fromEl && btn) {
      const from = fromEl.getBoundingClientRect()
      const to = btn.getBoundingClientRect()
      const ghost = document.createElement('div')
      ghost.className = 'studio-collapse-ghost'
      ghost.setAttribute('aria-hidden', 'true')
      ghost.style.left = `${from.left}px`
      ghost.style.top = `${from.top}px`
      ghost.style.width = `${from.width}px`
      ghost.style.height = `${Math.min(from.height, 220)}px`
      document.body.appendChild(ghost)
      const dx = to.left + to.width / 2 - (from.left + from.width / 2)
      const dy =
        to.top + to.height / 2 - (from.top + Math.min(from.height, 220) / 2)
      requestAnimationFrame(() => {
        ghost.style.transform = `translate(${dx}px, ${dy}px) scale(0.12)`
        ghost.style.opacity = '0'
      })
      window.setTimeout(() => ghost.remove(), 360)
    }
    userPinnedChatRef.current = false
    setPanelState((s) => stowPanel(s))
    dismissChatHistory()
  }, [dismissChatHistory])

  /**
   * ask_user / awaiting feedback: compact HUD only (no expanded chat scrim)
   * so the user can use the full preview, then answer from the HUD.
   */
  const openAskPanel = useCallback(() => {
    userPinnedChatRef.current = false
    setPanelState((prev) => openAskHud(prev))
    dismissChatHistory()
  }, [dismissChatHistory])

  /** Read-only HUD → conversational dialog (technical mode only). */
  const expandPanelToChat = useCallback(() => {
    if (!isTechnicalChatEnabled()) {
      userPinnedChatRef.current = false
      setPanelState((prev) => openSimpleHud(prev))
      dismissChatHistory()
      return
    }
    userPinnedChatRef.current = true
    setPanelState((prev) => expandHudToChat(prev))
    ensureChatHistory()
  }, [dismissChatHistory, ensureChatHistory])

  /** Rail / technical chat dock. */
  const enterConversationPanel = useCallback(() => {
    if (!isTechnicalChatEnabled()) {
      userPinnedChatRef.current = false
      setPanelState((prev) => openSimpleHud(prev))
      dismissChatHistory()
      return
    }
    userPinnedChatRef.current = true
    setPanelState((prev) => openChat(prev))
    ensureChatHistory()
  }, [dismissChatHistory, ensureChatHistory])

  /** Force open conversational dialog, or unified HUD in simple mode. */
  const enterChatPanel = useCallback(() => {
    enterConversationPanel()
  }, [enterConversationPanel])
  useEffect(() => {
    const w = window as ZaogetBackWindow
    if (!sessionActive) {
      delete w.__sepzokStudioChatOpen
      return
    }
    w.__sepzokStudioChatOpen = chatOpen
    return () => {
      delete w.__sepzokStudioChatOpen
    }
  }, [sessionActive, chatOpen])

  useEffect(() => {
    if (!sessionActive) return
    const w = window as ZaogetBackWindow
    w.__sepzokStudioChatBack = () => {
      if (!chatOpenRef.current) return false
      shrinkPanelToHud()
      w.__sepzokLastBackVia = 'studioChatBack'
      reportShellDebug({
        phase: 'back_handled',
        persist: false,
        data: { via: 'studioChatBack', chatOpen: true, ...captureBackTrace() },
      })
      return true
    }
    return () => {
      delete w.__sepzokStudioChatBack
    }
  }, [sessionActive, shrinkPanelToHud])

  useEffect(() => {
    if (!sessionActive) return
    return bindPopstate((state) => {
      if (ignoreChatPopRef.current) {
        ignoreChatPopRef.current = false
        return
      }
      if (chatOpenRef.current && state?.view !== 'studio-chat') {
        // System back / history: shrink to HUD (not stow).
        userPinnedChatRef.current = false
        setPanelState((prev) => shrinkToHud(prev))
      }
    })
  }, [sessionActive])
  useEffect(() => {
    setTechnicalChat(isTechnicalChatEnabled())
    return subscribeTechnicalChat(() => {
      const on = isTechnicalChatEnabled()
      setTechnicalChat(on)
      if (!on && panelStateRef.current.panel === 'chat') {
        userPinnedChatRef.current = false
        setPanelState((prev) => shrinkToHud(prev))
        dismissChatHistory()
      }
    })
  }, [dismissChatHistory])

  useEffect(() => {
    if (technicalChat && chatOpen && !isPocketHistoryTop('studio-chat')) {
      pushPocketView('studio-chat')
    }
  }, [technicalChat, chatOpen])
  useEffect(() => {
    if (
      !chatOpen ||
      messageDetail ||
      diagnosticOpen ||
      repairOpen ||
      newChatConfirmOpen
    ) {
      return
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') shrinkPanelToHud()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    chatOpen,
    shrinkPanelToHud,
    messageDetail,
    diagnosticOpen,
    repairOpen,
    newChatConfirmOpen,
  ])
  return {
    panelRef,
    chatOpen,
    showCompact,
    panelOpen,
    dockInset,
    setDockInset,
    chatOpenRef,
    panelStateRef,
    userPinnedChatRef,
    setPanelState,
    shrinkPanelToHud,
    openAskPanel,
    stowCurrentPanel,
    expandPanelToChat,
    enterChatPanel,
  }
}
