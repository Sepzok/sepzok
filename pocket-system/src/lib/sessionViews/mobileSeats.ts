/**
 * Session Views mobile context — maps conceptual seats onto host shell pages.
 * The three-seat bottom dock is retired. Navigation = home; conversation = node-scoped VoiceChat
 * (long-press or mode switch — never host chats list); surface = run.
 * Mode switch is on the conversation seat only. Run is full screen with no
 * switch; system back peels to conversation. Leave the node via system back
 * at the nav root (folder up first; no dedicated「离开」chrome).
 *
 * `active` and seat are memory-only (not persisted).
 */

export type SessionViewsMobileSeat = 'nav' | 'conversation' | 'surface'

/** Host view ids the seats navigate to. */
export type SessionViewsSeatHostView = 'home' | 'library' | 'chat' | 'run'

export const SESSION_VIEWS_MOBILE_SEATS: readonly {
  id: SessionViewsMobileSeat
  hostView: SessionViewsSeatHostView
}[] = [
  { id: 'nav', hostView: 'home' },
  { id: 'conversation', hostView: 'chat' },
  { id: 'surface', hostView: 'run' },
] as const

type Snapshot = {
  active: boolean
  seat: SessionViewsMobileSeat
}

let snapshot: Snapshot = { active: false, seat: 'nav' }
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

export function getSessionViewsMobileSnapshot(): Snapshot {
  return snapshot
}

export function subscribeSessionViewsMobile(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function enterSessionViewsMobileContext(
  seat: SessionViewsMobileSeat = 'nav',
): void {
  snapshot = { active: true, seat }
  emit()
}

/** Bumps when a space-menu leaf asks the host to open 对话席 (library chats). */
let conversationOpenTick = 0
const conversationOpenListeners = new Set<() => void>()

function emitConversationOpen() {
  for (const listener of conversationOpenListeners) listener()
}

export function getConversationOpenTick(): number {
  return conversationOpenTick
}

export function subscribeConversationOpen(listener: () => void): () => void {
  conversationOpenListeners.add(listener)
  return () => {
    conversationOpenListeners.delete(listener)
  }
}

/**
 * Enter Session Views 对话席 and ask the host to open node-scoped VoiceChat.
 * Never the host chats list — that was a misleading second chat surface.
 */
export function requestOpenConversationSeat(): void {
  snapshot = { active: true, seat: 'conversation' }
  emit()
  conversationOpenTick += 1
  emitConversationOpen()
}

/** Bumps when a space-menu leaf asks the host to open 运行席 (peer surface). */
let surfaceOpenTick = 0
const surfaceOpenListeners = new Set<() => void>()

function emitSurfaceOpen() {
  for (const listener of surfaceOpenListeners) listener()
}

export function getSurfaceOpenTick(): number {
  return surfaceOpenTick
}

export function subscribeSurfaceOpen(listener: () => void): () => void {
  surfaceOpenListeners.add(listener)
  return () => {
    surfaceOpenListeners.delete(listener)
  }
}

/** Enter Session Views 运行席 and ask the host to navigate to run. */
export function requestOpenSurfaceSeat(): void {
  snapshot = { active: true, seat: 'surface' }
  emit()
  surfaceOpenTick += 1
  emitSurfaceOpen()
}

export function leaveSessionViewsMobileContext(): void {
  if (!snapshot.active) return
  snapshot = { active: false, seat: snapshot.seat }
  emit()
}

/**
 * Host leave: clear peer run surface (and caller-cleared chat scope) then exit
 * SV mobile context. System back at nav root (after folder peel) uses this —
 * not a second UI exit.
 */
export function leaveSessionViewsMobileHost(
  clearSurface: () => void,
): boolean {
  if (!snapshot.active) return false
  clearSurface()
  leaveSessionViewsMobileContext()
  return true
}

export function setSessionViewsMobileSeat(seat: SessionViewsMobileSeat): void {
  snapshot = { active: true, seat }
  emit()
}

/**
 * Floating 运行 | 对话 on the conversation seat only.
 * The run seat is full screen; leaving the switch up there covers the app.
 * System back from run peels to conversation, where the switch is again.
 */
export function shouldShowSessionViewsModeSwitch(
  active: boolean,
  view: string,
): boolean {
  if (!active) return false
  const seat = seatForHostView(view)
  return seat === 'conversation'
}

/** Map host seat to float switch mode (nav has no float). */
export function sessionViewsModeFromSeat(
  seat: SessionViewsMobileSeat,
): 'conversation' | 'surface' | null {
  if (seat === 'conversation' || seat === 'surface') return seat
  return null
}

/**
 * Conversation still shows the switch, so system back from that seat goes to
 * 导航. Run has no switch; back peels history to conversation instead.
 */
export function shouldSessionViewsBackToNav(
  seat: SessionViewsMobileSeat,
): boolean {
  return seat === 'conversation'
}

export function hostViewForSeat(seat: SessionViewsMobileSeat): SessionViewsSeatHostView {
  const row = SESSION_VIEWS_MOBILE_SEATS.find((s) => s.id === seat)
  return row?.hostView ?? 'home'
}

/** Map host page → SV seat. Conversation is the chat launcher only; the chats list is not a seat. */
export function seatForHostView(view: string): SessionViewsMobileSeat | null {
  if (view === 'home' || view === 'scene') return 'nav'
  if (view === 'chat') return 'conversation'
  if (view === 'run') return 'surface'
  return null
}

export function resetSessionViewsMobileForTests(): void {
  snapshot = { active: false, seat: 'nav' }
  conversationOpenTick = 0
  surfaceOpenTick = 0
  emit()
  emitConversationOpen()
  emitSurfaceOpen()
}
