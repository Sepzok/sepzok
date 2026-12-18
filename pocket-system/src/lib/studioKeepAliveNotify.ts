/**
 * Studio FGS presentation + end-of-run shade ping.
 * Progress is the same soft HUD percent — not a real completion %.
 */
import { deliverRemindNotification } from './reminders.ts'
import {
  clampKeepAliveProgress,
  type TaskKeepAliveMeta,
} from './taskKeepAlive.ts'

export const STUDIO_RUN_NOTIFY_TAG = 'sepzap-studio-run'

export type StudioRunEndKind = 'done' | 'awaiting' | 'stopped'

export function resolveStudioRunEndKind(input: {
  awaitingUser: boolean
  completedOk: boolean
}): StudioRunEndKind {
  if (input.awaitingUser) return 'awaiting'
  if (input.completedOk) return 'done'
  return 'stopped'
}

/** End ping only when the user is not looking at Studio. */
export function shouldPresentStudioRunEndNotice(hidden: boolean): boolean {
  return hidden === true
}

export function studioKeepAliveUpdateMeta(input: {
  awaitingUser: boolean
  hudLine: string
  waitEtaLabel: string
  progressPercent: number
}): TaskKeepAliveMeta {
  const hud = input.hudLine.trim()
  const eta = input.awaitingUser ? '' : input.waitEtaLabel.trim()
  const text = [hud, eta].filter(Boolean).join(' · ')
  return {
    text,
    progress: clampKeepAliveProgress(input.progressPercent),
  }
}

export function studioRunEndNoticePayload(
  kind: StudioRunEndKind,
  tr: (key: string) => string,
): {
  title: string
  body: string
  tag: string
  mode: 'persist'
  vibrate: boolean
} {
  return {
    title: tr('studio.notify.run.title'),
    body: tr(`studio.notify.run.${kind}`),
    tag: STUDIO_RUN_NOTIFY_TAG,
    mode: 'persist',
    vibrate: true,
  }
}

export function presentStudioRunEndNotice(
  kind: StudioRunEndKind,
  tr: (key: string) => string,
  deliver: typeof deliverRemindNotification = deliverRemindNotification,
): void {
  try {
    deliver(studioRunEndNoticePayload(kind, tr))
  } catch {
    /* teardown must continue even if the shade ping fails */
  }
}
