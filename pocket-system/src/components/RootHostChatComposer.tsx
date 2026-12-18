import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useT } from '../lib/i18n/react'
import {
  HostChatComposer,
  type HostChatSendPayload,
} from './HostChatThreadFrame.tsx'
import {
  clearHostChatDraft,
  readHostChatDraft,
  setHostChatDraft,
  subscribeHostChatDraft,
} from '../lib/mobile/hostChatDraft.ts'
import {
  queueHostChatPendingSend,
  readHostChatComposerBridge,
  subscribeHostChatComposerBridge,
} from '../lib/mobile/hostChatComposerBridge.ts'
import {
  readRootHostChatSurface,
  subscribeRootHostChatSurface,
  type RootHostChatSurface,
} from '../lib/mobile/rootHostChatSurface.ts'
import {
  readHomeChatDockSlot,
  subscribeHomeChatDockSlot,
} from '../lib/mobile/homeChatDockSlot.ts'
import {
  readLibraryAssistantOverlay,
  subscribeLibraryAssistantOverlay,
} from '../lib/mobile/libraryAssistantOverlay.ts'
import {
  readHostChatSheet,
  subscribeHostChatSheet,
} from '../lib/mobile/hostChatSheet.ts'
import {
  isHostSpaceActive,
  subscribeHostPlugins,
} from '../lib/capability/context.ts'
import {
  HOME_CHAT_MESSAGE_OR_HOLD_PLACEHOLDER,
  HOME_CHAT_MESSAGE_PLACEHOLDER,
  homeDockVoiceInputOn,
} from '../lib/mobile/homeDockVoice.ts'
import {
  readHomeChatHoldTarget,
  subscribeHomeChatHoldTarget,
} from '../lib/mobile/homeChatHoldTarget.ts'
import { startChatHoldFromPointer } from './ChatHoldOverlay.tsx'
import {
  readChatHoldUi,
  subscribeChatHoldUi,
} from '../lib/mobile/chatHoldUi.ts'
import { initialChatHoldState } from '../lib/mobile/chatHoldGesture.ts'
import './root-host-chat-composer.css'

export type RootHostChatComposerProps = {
  onOpenVoiceChat: () => void
  /**
   * `global`: the home dock strip (positioned from the dock slot).
   * `sheet`: the conversation composer inside the host chat sheet foot, in flow.
   */
  placement?: 'global' | 'sheet'
}

function composerHeightCssVar(heightPx: number): void {
  const root = document.documentElement
  root.style.setProperty('--root-host-chat-composer-height', `${heightPx}px`)
}

export function RootHostChatComposer({
  onOpenVoiceChat,
  placement = 'global',
}: RootHostChatComposerProps) {
  const inSheet = placement === 'sheet'
  const t = useT()
  const wrapRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const openedOnFocusRef = useRef(false)
  const surface = useSyncExternalStore(
    subscribeRootHostChatSurface,
    readRootHostChatSurface,
    readRootHostChatSurface,
  )
  const draft = useSyncExternalStore(
    subscribeHostChatDraft,
    readHostChatDraft,
    readHostChatDraft,
  )
  const bridge = useSyncExternalStore(
    subscribeHostChatComposerBridge,
    readHostChatComposerBridge,
    () => null,
  )
  const slot = useSyncExternalStore(
    subscribeHomeChatDockSlot,
    readHomeChatDockSlot,
    () => null,
  )
  const libraryAssistantOpen = useSyncExternalStore(
    subscribeLibraryAssistantOverlay,
    readLibraryAssistantOverlay,
    () => false,
  )
  const hostChatSheetOpen = useSyncExternalStore(
    subscribeHostChatSheet,
    readHostChatSheet,
    () => false,
  )
  const holdTarget = useSyncExternalStore(
    subscribeHomeChatHoldTarget,
    readHomeChatHoldTarget,
    readHomeChatHoldTarget,
  )
  const holdUi = useSyncExternalStore(
    subscribeChatHoldUi,
    readChatHoldUi,
    initialChatHoldState,
  )

  // Hold-to-talk needs the speech plugin; no plugin means no voice strip and
  // no hold gesture on the home bar (the field stays a plain text input).
  const voiceInstalled = useSyncExternalStore(
    subscribeHostPlugins,
    () => isHostSpaceActive('speech.asr'),
    () => false,
  )
  const voiceOn = voiceInstalled && homeDockVoiceInputOn()
  // Organize assistant sits on home manage; keep the home strip from painting
  // through the sheet (z-index alone is not enough for focus / hit targets).
  // The conversation composer lives in the sheet foot; the global instance only
  // ever paints the home strip.
  const hidden = inSheet
    ? false
    : surface !== 'home-strip' ||
      libraryAssistantOpen ||
      hostChatSheetOpen
  const homeStrip =
    !inSheet &&
    surface === 'home-strip' &&
    !libraryAssistantOpen &&
    !hostChatSheetOpen

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (inSheet) return
    if (!el || hidden) {
      composerHeightCssVar(0)
      return
    }
    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentBoxSize?.[0]
      const height = box?.blockSize ?? el.getBoundingClientRect().height
      composerHeightCssVar(Math.ceil(height))
    })
    ro.observe(el)
    composerHeightCssVar(Math.ceil(el.getBoundingClientRect().height))
    return () => {
      ro.disconnect()
      composerHeightCssVar(0)
    }
  }, [hidden, surface, inSheet])

  useEffect(() => {
    if (holdUi.phase !== 'voice_armed') return
    textareaRef.current?.blur()
  }, [holdUi.phase])

  useEffect(() => {
    if (surface !== 'home-strip') {
      openedOnFocusRef.current = false
    }
  }, [surface])

  useEffect(() => {
    if (!hidden) return
    textareaRef.current?.blur()
  }, [hidden])

  const onSend = useCallback(
    (payload: HostChatSendPayload) => {
      const hasContent = Boolean(payload.text.trim() || payload.images.length)
      if (!hasContent) return
      // Home strip (and any moment before the chat page mounts a bridge) must
      // open the conversation — otherwise Enter / 发送 clears the draft and
      // leaves the user on home with nothing sent.
      if (homeStrip || !bridge) {
        onOpenVoiceChat()
      }
      if (bridge) {
        bridge.send(payload)
        clearHostChatDraft()
        return
      }
      queueHostChatPendingSend(payload)
      clearHostChatDraft()
    },
    [bridge, homeStrip, onOpenVoiceChat],
  )

  const onComposerFocus = useCallback(() => {
    if (!homeStrip) return
    if (openedOnFocusRef.current) return
    openedOnFocusRef.current = true
    onOpenVoiceChat()
  }, [homeStrip, onOpenVoiceChat])

  const onPointerDownCapture = useCallback(
    (event: ReactPointerEvent) => {
      if (!homeStrip || !voiceOn) return
      if (event.button !== 0) return
      const active = document.activeElement
      if (active === textareaRef.current) return
      startChatHoldFromPointer(event, holdTarget)
    },
    [holdTarget, homeStrip, voiceOn],
  )

  const placeholder = voiceOn
    ? t(HOME_CHAT_MESSAGE_OR_HOLD_PLACEHOLDER)
    : t(HOME_CHAT_MESSAGE_PLACEHOLDER)

  const layoutStyle = inSheet ? undefined : layoutForSurface(surface, slot)
  // Home strip is positioned from the dock slot. No slot (search open, or
  // dock unmounted) → hide; never paint a fixed composer without coordinates.
  const homeStripMissingSlot = !inSheet && homeStrip && !slot

  if (hidden || homeStripMissingSlot) {
    return (
      <div
        className="root-host-chat root-host-chat--hidden"
        data-testid="root-host-chat-composer"
        hidden
        aria-hidden
      />
    )
  }

  const busy = bridge?.busy ?? false
  const blocked = bridge?.blocked ?? false
  const allowMedia = bridge?.allowMedia ?? true

  return (
    <div
      ref={wrapRef}
      className={[
        'root-host-chat',
        // Hidden returned above: what paints is the home strip or the sheet foot.
        homeStrip ? 'root-host-chat--home-strip' : 'root-host-chat--sheet',
      ].join(' ')}
      data-testid="root-host-chat-composer"
      style={layoutStyle}
      onPointerDownCapture={onPointerDownCapture}
    >
      <HostChatComposer
        draft={draft}
        busy={busy}
        blocked={blocked}
        // The home strip has no attach menu of its own: the camera button on the
        // dock row puts the photo in the shared draft, the conversation shows it.
        allowMedia={allowMedia && !homeStrip}
        sharedImages
        onDraft={setHostChatDraft}
        onSend={onSend}
        placeholder={placeholder}
        textareaRef={textareaRef}
        onComposerFocus={onComposerFocus}
        className={homeStrip ? 'root-host-chat-composer-inner' : undefined}
      />
    </div>
  )
}

function layoutForSurface(
  surface: RootHostChatSurface,
  slot: ReturnType<typeof readHomeChatDockSlot>,
): CSSProperties | undefined {
  if (surface === 'home-strip' && slot) {
    return {
      left: slot.left,
      top: slot.top,
      width: slot.width,
      height: slot.height,
    }
  }
  return undefined
}