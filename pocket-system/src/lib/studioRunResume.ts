import {
  findLastUserTaskPrompt,
  type PendingContinue,
} from './agent/continueResume.ts'
import type { PocketApp } from '../types'
import type { StudioLiveSnapshot } from './studio/session.ts'
import type { StudioRunLease } from './studioRunLease.ts'
import { PHASE_PROGRESS_ANCHORS } from './studioWaitProgress.ts'

/** What happened to a Studio run when the user returns to the foreground. */
export type ForegroundRunFate =
  | 'alive'
  | 'settling'
  | 'killed'
  | 'stale-lease'
  | 'foreign-lease'
  | 'idle'

export function classifyForegroundRun(input: {
  busy: boolean
  leaseAppId: string | null
  studioAppId: string
  hasPendingContinue: boolean
  /** Native FGS loop still holds this runId. */
  nativeRunAlive?: boolean
  /**
   * The JS run is still executing (its finally has not cleared the lease), even
   * though busy was already dropped — e.g. the user pressed stop while the run
   * was applying its result. The run closes its own lease; it was not killed.
   */
  runSettling?: boolean
}): ForegroundRunFate {
  if (input.busy || input.nativeRunAlive) return 'alive'
  if (!input.leaseAppId) return 'idle'
  if (input.runSettling && input.leaseAppId === input.studioAppId) {
    return 'settling'
  }
  if (input.leaseAppId !== input.studioAppId) return 'foreign-lease'
  if (input.hasPendingContinue) return 'stale-lease'
  return 'killed'
}

/** Only clear the global lease when it belongs to this Studio app. */
export function shouldClearStudioRunLease(fate: ForegroundRunFate): boolean {
  return fate === 'killed' || fate === 'stale-lease'
}

/** Global lease is one slot; never resume another session's native run. */
export function ownStudioLeaseNativeRunId(
  lease: Pick<StudioRunLease, 'appId' | 'nativeRunId'> | null | undefined,
  appId: string,
): string | undefined {
  const id = appId.trim()
  if (!lease || !id || lease.appId !== id) return undefined
  const nativeId = lease.nativeRunId?.trim()
  return nativeId || undefined
}

/** Native still running or waiting: catch up first; only start follow if none is open. */
export function planNativeForegroundCatchup(input: {
  nativePhase?: string | null
  alreadyFollowing: boolean
  lastAppliedSeq: number
}): { catchUp: boolean; startFollow: boolean; afterSeq: number } {
  const afterSeq =
    Number.isFinite(input.lastAppliedSeq) && input.lastAppliedSeq > 0
      ? Math.floor(input.lastAppliedSeq)
      : 0
  // A finished native run may outlive the original WebView. Consume the
  // terminal snapshot once, without starting another foreground service.
  if (input.nativePhase === 'done') {
    return { catchUp: !input.alreadyFollowing, startFollow: !input.alreadyFollowing, afterSeq }
  }
  const live =
    input.nativePhase === 'running' || input.nativePhase === 'awaiting_user'
  if (!live) {
    return { catchUp: false, startFollow: false, afterSeq }
  }
  return {
    catchUp: true,
    startFollow: input.nativePhase === 'running' && !input.alreadyFollowing,
    afterSeq,
  }
}

export function shouldHydrateHomeStudioFromLease(input: {
  hasSession: boolean
  nativePhase?: string | null
  leaseAppId?: string | null
}): boolean {
  if (!input.leaseAppId?.trim()) return false
  if (input.hasSession) return false
  return (
    input.nativePhase === 'running' || input.nativePhase === 'awaiting_user'
  )
}

export function homeStudioSnapshotFromLease(input: {
  appId: string
  appName: string
  nativePhase: 'running' | 'awaiting_user'
  pendingContinue?: boolean
  speechAsk?: StudioLiveSnapshot['speechAsk']
}): StudioLiveSnapshot {
  const running = input.nativePhase === 'running'
  return {
    appId: input.appId,
    appName: input.appName,
    busy: running,
    awaitingUser: input.nativePhase === 'awaiting_user',
    pendingContinue: Boolean(input.pendingContinue),
    hudPhase: running ? 'thinking' : null,
    softProgress: running ? PHASE_PROGRESS_ANCHORS.thinking : 0,
    speech: null,
    speechAsk: input.speechAsk ?? null,
    bubbleOpen: false,
    speechMuted: false,
  }
}

export function pendingContinueFromKilledLease(
  app: PocketApp,
  lease: StudioRunLease,
  now = Date.now(),
): PendingContinue {
  return {
    reason: 'aborted',
    lastUserPrompt:
      lease.lastUserPrompt?.trim() ||
      findLastUserTaskPrompt(app.messages) ||
      undefined,
    lastAssistant: '',
    taskBrief: lease.taskBrief ?? app.taskBrief ?? null,
    stoppedAt: now,
  }
}
