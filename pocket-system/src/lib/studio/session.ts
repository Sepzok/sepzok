/**
 * Live Studio session snapshots — keyed by app, survive leaving Studio view.
 */
import type { AskChipId, AskPurpose } from '../agent/askResume.ts'
import { resolveStudioBackTarget, type StudioBackTarget } from '../lazyCreate.ts'
import type { HudPlainPhase } from '../studioHudPlain.ts'
import type { BubbleSnoozeId, BubbleSpeech } from './speechBubble.ts'

export type StudioSessionAsk = {
  question: string
  options?: string[]
  purpose?: AskPurpose
  acceptLabel?: string
  layoutAsk?: boolean
  rows?: import('../agent/askRows.ts').AskTableRow[]
}

export type StudioLiveSnapshot = {
  appId: string
  appName: string
  busy: boolean
  awaitingUser: boolean
  pendingContinue: boolean
  hudPhase: HudPlainPhase | null
  softProgress: number
  speech: BubbleSpeech | null
  speechAsk: StudioSessionAsk | null
  bubbleOpen: boolean
  speechMuted: boolean
  speechProgress?: number
  /** Parked completion bubble may offer 去使用. */
  offerUse?: boolean
  homeOffer?: { add: boolean; pack: boolean; pinBusy?: boolean } | null
}

export type StudioSessionActions = {
  onAnswerAsk?: (answer: string, chipId?: AskChipId) => void
  onReport?: () => void
  onDismissAsk?: () => void
  onContinue?: () => void
  onDismissContinue?: () => void
  onUse?: () => void
  onHomeAdd?: () => void
  onHomePack?: () => void
  onHomeLater?: () => void
  onSpeechSnooze?: (id: BubbleSnoozeId) => void
  onSpeechReopen?: () => void
  focusAskComposer?: () => void
}

export type StudioOverlayStatus = 'busy' | 'ask' | 'continue' | 'reply' | 'idle'

export type StudioLeavePlan = {
  park: boolean
  target: StudioBackTarget
}

export type StudioParkReconcile = 'noop' | 'park' | 'drop'

/** Why the live-session limit confirm is shown. */
export type StudioLiveLimitReason = 'open' | 'park' | 'run'

export type StudioLiveLimitGate = {
  needed: boolean
  projected: number
  limit: number
  reason: StudioLiveLimitReason
}

/** Warn before keeping more than this many live Studio sessions mounted. */
export const STUDIO_LIVE_PARK_SOFT_LIMIT = 3

const listeners = new Set<() => void>()
const snapshots = new Map<string, StudioLiveSnapshot>()
const actions = new Map<string, StudioSessionActions>()
let notifyScheduled = false

function sameSpeech(
  a: BubbleSpeech | null | undefined,
  b: BubbleSpeech | null | undefined,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.kind === b.kind &&
    a.text === b.text &&
    (a.notes ?? '') === (b.notes ?? '')
  )
}

function sameAsk(
  a: StudioSessionAsk | null | undefined,
  b: StudioSessionAsk | null | undefined,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.question === b.question &&
    a.purpose === b.purpose &&
    a.acceptLabel === b.acceptLabel &&
    a.layoutAsk === b.layoutAsk &&
    JSON.stringify(a.options ?? null) === JSON.stringify(b.options ?? null) &&
    JSON.stringify(a.rows ?? null) === JSON.stringify(b.rows ?? null)
  )
}

export function studioLiveSnapshotEqual(
  a: StudioLiveSnapshot,
  b: StudioLiveSnapshot,
): boolean {
  return (
    a.appId === b.appId &&
    a.appName === b.appName &&
    a.busy === b.busy &&
    a.awaitingUser === b.awaitingUser &&
    a.pendingContinue === b.pendingContinue &&
    a.hudPhase === b.hudPhase &&
    a.softProgress === b.softProgress &&
    a.bubbleOpen === b.bubbleOpen &&
    a.speechMuted === b.speechMuted &&
    a.speechProgress === b.speechProgress &&
    a.offerUse === b.offerUse &&
    a.homeOffer?.add === b.homeOffer?.add &&
    a.homeOffer?.pack === b.homeOffer?.pack &&
    a.homeOffer?.pinBusy === b.homeOffer?.pinBusy &&
    sameSpeech(a.speech, b.speech) &&
    sameAsk(a.speechAsk, b.speechAsk)
  )
}

/** Stable key so host chrome can skip re-renders when only action closures change. */
export function readStudioOverlayRevision(): string {
  if (snapshots.size === 0) return ''
  return [...snapshots.values()]
    .map(
      (s) =>
        `${s.appId}:${s.busy ? 1 : 0}${s.awaitingUser ? 1 : 0}${s.pendingContinue ? 1 : 0}${s.speechMuted ? 1 : 0}${s.bubbleOpen ? 1 : 0}`,
    )
    .sort()
    .join('|')
}

function notify(): void {
  if (notifyScheduled) return
  notifyScheduled = true
  queueMicrotask(() => {
    notifyScheduled = false
    for (const callback of listeners) callback()
  })
}

export function readStudioSession(appId: string): StudioLiveSnapshot | null {
  return snapshots.get(appId) ?? null
}

export function listStudioSessions(): StudioLiveSnapshot[] {
  return [...snapshots.values()]
}

export function readStudioSessionActions(
  appId: string,
): StudioSessionActions | null {
  const row = actions.get(appId)
  return row ?? null
}

export function publishStudioSession(
  appId: string,
  next: StudioLiveSnapshot | null,
): void {
  if (next) {
    const prev = snapshots.get(appId)
    if (prev && studioLiveSnapshotEqual(prev, next)) return
    snapshots.set(appId, next)
  } else if (!snapshots.delete(appId)) {
    return
  }
  notify()
}

export function registerStudioSessionActions(
  appId: string,
  next: StudioSessionActions,
): void {
  actions.set(appId, next)
  notify()
}

export function clearStudioSessionIf(appId: string): void {
  if (!snapshots.has(appId) && !actions.has(appId)) return
  snapshots.delete(appId)
  actions.delete(appId)
  notify()
}

export function subscribeStudioSession(callback: () => void): () => void {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

/** Workspace / account switch: drop live Studio overlays without removing subscribers. */
export function clearStudioSessionsForWorkspaceSwitch(): void {
  if (snapshots.size === 0 && actions.size === 0) return
  snapshots.clear()
  actions.clear()
  notify()
}

export function resetStudioSessionForTests(): void {
  snapshots.clear()
  actions.clear()
  listeners.clear()
}

export function isStudioSessionLive(
  session: StudioLiveSnapshot | null | undefined,
): boolean {
  if (!session) return false
  return session.busy || session.awaitingUser || session.pendingContinue
}

export function anyStudioSessionLive(
  rows: Iterable<StudioLiveSnapshot | null | undefined>,
): boolean {
  for (const row of rows) {
    if (isStudioSessionLive(row)) return true
  }
  return false
}

export function studioOverlayStatus(
  session: StudioLiveSnapshot | null,
): StudioOverlayStatus {
  if (!session) return 'idle'
  if (session.awaitingUser) return 'ask'
  if (session.pendingContinue) return 'continue'
  if (session.busy) return 'busy'
  if (session.speech?.kind === 'reply' || session.offerUse) return 'reply'
  return 'idle'
}

/** User attention first, then unfinished, then in-flight work. */
export const PARKED_OVERLAY_STATUS_RANK: Record<StudioOverlayStatus, number> = {
  ask: 0,
  continue: 1,
  busy: 2,
  reply: 3,
  idle: 4,
}

export function sortParkedOverlaySessions(
  rows: readonly StudioLiveSnapshot[],
): StudioLiveSnapshot[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const rank =
        PARKED_OVERLAY_STATUS_RANK[studioOverlayStatus(a.row)] -
        PARKED_OVERLAY_STATUS_RANK[studioOverlayStatus(b.row)]
      return rank !== 0 ? rank : a.index - b.index
    })
    .map((entry) => entry.row)
}

export function leadParkedOverlaySession(
  rows: readonly StudioLiveSnapshot[],
): StudioLiveSnapshot | null {
  return sortParkedOverlaySessions(rows)[0] ?? null
}

/**
 * One actionable bubble even when several parked sessions need attention.
 * Status chatter stays list-only in a stack so it cannot cover continue/ask.
 */
export function shouldShowParkedOverlayBubble(
  lead: StudioLiveSnapshot | null,
  multi: boolean,
): boolean {
  if (!lead?.bubbleOpen || !lead.speech || lead.speechMuted) return false
  if (lead.speech.kind === 'status') return !multi
  return true
}

export type ParkedOverlayDismissKind = 'continue' | 'ask' | 'idle'

/** How the overlay close mark should clear this row. Busy work cannot be dismissed here. */
export function parkedOverlayDismissKind(
  session: StudioLiveSnapshot,
): ParkedOverlayDismissKind | null {
  if (session.pendingContinue) return 'continue'
  if (session.awaitingUser) return 'ask'
  if (!isStudioSessionLive(session)) return 'idle'
  return null
}

/**
 * Parked session only while create work is live and the user has not closed
 * the question / continue card. Idle parked sessions stay off-screen.
 */
export function shouldShowStudioParkedSession(
  session: StudioLiveSnapshot | null,
): boolean {
  if (!session || !isStudioSessionLive(session)) return false
  if (session.speechMuted && !session.busy) return false
  return true
}

/**
 * Overlay ids for sessions that are off the Studio foreground.
 * Includes already-parked rows and live rows that have not been flagged
 * parked yet (orbit / bottom-nav leave Studio before reconcile parks).
 */
export function listStudioOverlayAppIds(input: {
  viewIsStudio: boolean
  activeAppId: string | null
  sessions: Array<{ appId: string; parked: boolean }>
}): string[] {
  return input.sessions
    .filter((row) => {
      const foreground =
        input.viewIsStudio && input.activeAppId === row.appId && !row.parked
      if (foreground) return false
      if (!row.parked && !isStudioSessionLive(readStudioSession(row.appId))) {
        return false
      }
      return shouldShowStudioParkedSession(readStudioSession(row.appId))
    })
    .map((row) => row.appId)
}

export function resolveStudioLeavePlan(input: {
  live: boolean
  isPendingCreate: boolean
  isHomeApp: boolean
  keepCreate?: boolean
}): StudioLeavePlan {
  return {
    // Park committed / live / discussed creates so leave can hide Studio without
    // unmounting AppStudioView on the same turn (catalog-scale studio→chats).
    // Empty pending creates still drop + discard.
    park:
      input.live ||
      input.keepCreate === true ||
      !input.isPendingCreate,
    target: resolveStudioBackTarget({
      isPendingCreate: input.isPendingCreate,
      isHomeApp: input.isHomeApp,
    }),
  }
}

export function shouldHoldPendingCreate(input: {
  parkedAppIds: string[]
  snapshots: Iterable<StudioLiveSnapshot | null | undefined>
}): boolean {
  if (input.parkedAppIds.length > 0) return true
  return anyStudioSessionLive(input.snapshots)
}

/** @returns park when live; otherwise drop the foreground session. */
export function resolveParkIfLiveElseDrop(live: boolean): 'park' | 'drop' {
  return live ? 'park' : 'drop'
}

export function reconcileForegroundStudioPark(input: {
  viewIsStudio: boolean
  foregroundAppId: string | null
  hasForegroundEntry: boolean
  foregroundParked: boolean
  live: boolean
}): StudioParkReconcile {
  if (input.viewIsStudio || !input.foregroundAppId || !input.hasForegroundEntry) {
    return 'noop'
  }
  if (input.foregroundParked) return 'noop'
  return input.live ? 'park' : 'drop'
}

export function countLiveStudioSessions(appIds: string[]): number {
  let count = 0
  for (const appId of appIds) {
    if (isStudioSessionLive(readStudioSession(appId))) count += 1
  }
  return count
}

/** Live sessions after openStudio parks the current foreground (if any). */
export function projectLiveStudioCountAfterOpen(input: {
  sessionAppIds: string[]
  activeId: string | null
  fromViewIsStudio: boolean
  targetAppId: string
}): number {
  const remaining = new Set(input.sessionAppIds)
  if (
    input.fromViewIsStudio &&
    input.activeId &&
    input.activeId !== input.targetAppId
  ) {
    const live = isStudioSessionLive(readStudioSession(input.activeId))
    if (live) remaining.add(input.activeId)
    else remaining.delete(input.activeId)
  }
  remaining.add(input.targetAppId)
  return countLiveStudioSessions([...remaining])
}

export function shouldConfirmStudioLiveLimitBeforeOpen(input: {
  sessionAppIds: string[]
  activeId: string | null
  fromViewIsStudio: boolean
  targetAppId: string
  limit?: number
}): { needed: boolean; projected: number; limit: number } {
  const limit = input.limit ?? STUDIO_LIVE_PARK_SOFT_LIMIT
  const willParkLive =
    input.fromViewIsStudio &&
    Boolean(input.activeId) &&
    input.activeId !== input.targetAppId &&
    isStudioSessionLive(readStudioSession(input.activeId!))
  if (!willParkLive) {
    return { needed: false, projected: 0, limit }
  }
  const projected = projectLiveStudioCountAfterOpen(input)
  return {
    needed: projected > limit,
    projected,
    limit,
  }
}

function countLiveParkedSessions(
  sessions: Array<{ appId: string; parked: boolean }>,
): number {
  let count = 0
  for (const row of sessions) {
    if (row.parked && isStudioSessionLive(readStudioSession(row.appId))) {
      count += 1
    }
  }
  return count
}

/** Confirm before parking a live foreground session off-screen. */
export function shouldConfirmStudioLiveLimitBeforePark(input: {
  appId: string
  sessions: Array<{ appId: string; parked: boolean }>
  limit?: number
}): { needed: boolean; projected: number; limit: number } {
  const limit = input.limit ?? STUDIO_LIVE_PARK_SOFT_LIMIT
  const row = input.sessions.find((session) => session.appId === input.appId)
  if (!isStudioSessionLive(readStudioSession(input.appId)) || row?.parked) {
    return {
      needed: false,
      projected: countLiveParkedSessions(input.sessions),
      limit,
    }
  }
  const projected = countLiveParkedSessions(
    input.sessions.map((session) =>
      session.appId === input.appId ? { ...session, parked: true } : session,
    ),
  )
  return {
    needed: projected > limit,
    projected,
    limit,
  }
}

/** Confirm before starting agent work while other live sessions exist. */
export function shouldConfirmStudioLiveLimitBeforeRun(
  appId: string,
  limit?: number,
): { needed: boolean; projected: number; limit: number } {
  const resolvedLimit = limit ?? STUDIO_LIVE_PARK_SOFT_LIMIT
  if (isStudioSessionLive(readStudioSession(appId))) {
    return { needed: false, projected: 0, limit: resolvedLimit }
  }
  const others = listStudioSessions().filter(
    (row) => row.appId !== appId && isStudioSessionLive(row),
  )
  const projected = others.length + 1
  return {
    needed: projected > resolvedLimit,
    projected,
    limit: resolvedLimit,
  }
}

/** Park live foreground row or drop idle when switching Studio apps. */
export function reconcileForegroundSwitchRow<
  T extends { parked: boolean },
>(next: Record<string, T>, curId: string, targetAppId: string): void {
  if (!curId || curId === targetAppId || !next[curId] || next[curId].parked) {
    return
  }
  if (isStudioSessionLive(readStudioSession(curId))) {
    next[curId] = { ...next[curId], parked: true }
    return
  }
  delete next[curId]
}

export function resolveStudioLiveLimitGate(
  input:
    | {
        reason: 'open'
        sessionAppIds: string[]
        activeId: string | null
        fromViewIsStudio: boolean
        targetAppId: string
        limit?: number
      }
    | {
        reason: 'park'
        appId: string
        sessions: Array<{ appId: string; parked: boolean }>
        limit?: number
      }
    | {
        reason: 'run'
        appId: string
        limit?: number
      },
): StudioLiveLimitGate {
  if (input.reason === 'open') {
    const row = shouldConfirmStudioLiveLimitBeforeOpen(input)
    return { ...row, reason: 'open' }
  }
  if (input.reason === 'park') {
    const row = shouldConfirmStudioLiveLimitBeforePark(input)
    return { ...row, reason: 'park' }
  }
  const row = shouldConfirmStudioLiveLimitBeforeRun(input.appId, input.limit)
  return { ...row, reason: 'run' }
}

/** Product A: user-initiated park; cancel → stay, do not navigate. */
export type StudioParkIntent = 'explicit' | 'reconcile'

/** Product B1: reconcile cancel drops the session; explicit cancel does not. */
export function shouldDropStudioSessionOnParkCancel(
  intent: StudioParkIntent,
): boolean {
  return intent === 'reconcile'
}
