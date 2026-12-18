/**
 * DEV / CDP home + chats surface openers for hostProbe.
 */
import { getCloudSessionToken } from './cloud/prefs.ts'
import { markCreateGuideDone } from './createGuide/state.ts'
import { getFirstRunPhase, markFirstRunDone } from './firstRun/state.ts'
import { isInviteGateSettled, setInviteGateState } from './inviteGate.ts'
import { clearLastSession } from './lastSession.ts'
import { readPocketHistoryState, replacePocketView } from './navHistory.ts'
import { closeHostCapabilitySheet } from './ondevice/capabilitySheet.ts'

export type HostProbeEnterHome = {
  ok: true
  reloading: boolean
  firstRunPhase: ReturnType<typeof getFirstRunPhase>
  inviteSettled: boolean
}

export type HostProbeGoHome =
  | (HostProbeEnterHome & { hasToken: true })
  | { ok: false; error: 'no_session' }

export function isInviteGateUiOpen(): boolean {
  if (typeof document === 'undefined') return false
  return Boolean(
    document.querySelector('.first-run-invite') ||
      document.querySelector('.invite-gate-page'),
  )
}

function dismissFirstRunInviteCard(): void {
  if (typeof document === 'undefined') return
  const btn = document.querySelector('.first-run-invite-dismiss') as {
    click?: () => void
  } | null
  if (btn && typeof btn.click === 'function') btn.click()
}

function isHostSceneView(): boolean {
  if (typeof history === 'undefined') return true
  const view = readPocketHistoryState()?.view
  return !view || view === 'scene' || view === 'home'
}

function replaceHostScene(): void {
  if (typeof window === 'undefined') return
  replacePocketView('scene')
  window.dispatchEvent(
    new PopStateEvent('popstate', { state: { pocket: true, view: 'scene' } }),
  )
}

export function settleHostProbeHome(kind: 'guest' | 'session'): HostProbeEnterHome {
  markFirstRunDone()
  markCreateGuideDone()
  closeHostCapabilitySheet()
  clearLastSession()
  if (kind === 'guest') {
    setInviteGateState('skipped')
  } else {
    setInviteGateState('redeemed')
  }
  dismissFirstRunInviteCard()
  const reloading = isInviteGateUiOpen()
  if (
    reloading &&
    typeof location !== 'undefined' &&
    typeof location.reload === 'function'
  ) {
    location.reload()
  } else if (!isHostSceneView()) {
    replaceHostScene()
  }
  return {
    ok: true,
    reloading,
    firstRunPhase: getFirstRunPhase(),
    inviteSettled: isInviteGateSettled(),
  }
}

/**
 * Guest home for CDP / emulator tests. Settles invite + first-run and
 * dismisses the capability sheet. Does not write a session token.
 * Default emulator ready does not call this; use EMU_CDP_GUEST=1.
 */
export function hostProbeEnterHome(): HostProbeEnterHome {
  return settleHostProbeHome('guest')
}

/** Signed-in home: keep the real session. Fails without a token. */
export function hostProbeGoHome(): HostProbeGoHome {
  if (!getCloudSessionToken()) return { ok: false, error: 'no_session' }
  return { ...settleHostProbeHome('session'), hasToken: true }
}

/** Opens the chats list (same handler as conversation-page「对话」). */
let openChatsSurfaceSink: (() => void) | null = null
/** Opens root voice conversation page. */
let openVoiceChatSink: (() => void) | null = null

export function bindHostProbeOpenChatsSurface(
  fn: (() => void) | null,
): void {
  openChatsSurfaceSink = fn
}

export function bindHostProbeOpenVoiceChat(fn: (() => void) | null): void {
  openVoiceChatSink = fn
}

export function hostProbeOpenVoiceChat(): { ok: boolean; error?: string } {
  if (!openVoiceChatSink) return { ok: false, error: 'no_voice_chat_open' }
  openVoiceChatSink()
  return { ok: true }
}

/**
 * Discover, library, and settings live on the home dock
 * (desktop uses the project dock). A chat page does not mount them.
 */
export function hostProbeEnsureChatPageChrome(): { ok: boolean; error?: string } {
  if (typeof document === 'undefined') {
    return { ok: false, error: 'no_document' }
  }
  const dock = document.querySelector(
    '[data-testid="home-chat-dock"], [data-guide-target="dock-project"]',
  )
  if (dock) return { ok: true }
  return { ok: false, error: 'dock_not_ready' }
}

/**
 * Open chats library via the bound openChatsList handler.
 * (The old conversation-page「对话」button is retired; the guide-target
 * click above is a legacy fallback for already-running pages.)
 */
export function hostProbeOpenChatsSurface(): { ok: boolean; error?: string } {
  if (typeof document === 'undefined') {
    return { ok: false, error: 'no_document' }
  }
  const el = document.querySelector(
    '[data-guide-target="chat-page-chats"]',
  ) as HTMLElement | null
  if (el) {
    el.click()
    return { ok: true }
  }
  if (!openChatsSurfaceSink) {
    return { ok: false, error: 'no_chat_page_chats' }
  }
  openChatsSurfaceSink()
  return { ok: true }
}
