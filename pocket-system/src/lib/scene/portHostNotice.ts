import { getFullscreenLiveAppId } from './liveFrames.ts'
import type { PortHostNotice } from './types.ts'

export type PortHostNoticeKind = 'success' | 'error'

export type PortHostNoticeState = {
  kind: PortHostNoticeKind
  targetAppId: string
  appName: string
  revision: number
}

const AUTO_DISMISS_MS = 5000

let current: PortHostNoticeState | null = null
let revision = 0
let dismissTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) fn()
}

function clearTimer(): void {
  if (dismissTimer != null) {
    clearTimeout(dismissTimer)
    dismissTimer = null
  }
}

export function subscribePortHostNotice(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function getPortHostNotice(): PortHostNoticeState | null {
  return current
}

export function getPortHostNoticeRevision(): number {
  return revision
}

export function dismissPortHostNotice(): void {
  clearTimer()
  if (!current) return
  current = null
  revision += 1
  notify()
}

export function offerPortHostNotice(input: {
  kind: PortHostNoticeKind
  targetAppId: string
  appName: string
  hostNotice?: PortHostNotice
  opened?: boolean
}): PortHostNoticeState | null {
  if (input.kind === 'success' && input.hostNotice === 'none') return null
  if (input.kind === 'success' && input.opened) return null
  if (
    input.kind === 'success' &&
    getFullscreenLiveAppId() === input.targetAppId
  ) {
    return null
  }
  clearTimer()
  revision += 1
  current = {
    kind: input.kind,
    targetAppId: input.targetAppId,
    appName: input.appName,
    revision,
  }
  // Success needs View — do not auto-dismiss (race with e2e / slow tap).
  // Errors still clear so a failed bar does not stick forever.
  if (input.kind === 'error') {
    dismissTimer = setTimeout(() => {
      dismissPortHostNotice()
    }, AUTO_DISMISS_MS)
    if (typeof dismissTimer === 'object' && dismissTimer) {
      ;(dismissTimer as { unref?: () => void }).unref?.()
    }
  }
  notify()
  return current
}

/** Dismiss the success bar and return the app to open. Timeout dismiss returns null. */
export function confirmPortHostNoticeView(): string | null {
  if (!current || current.kind !== 'success') {
    dismissPortHostNotice()
    return null
  }
  const id = current.targetAppId
  dismissPortHostNotice()
  return id
}

export function resetPortHostNoticeForTests(): void {
  clearTimer()
  current = null
  revision = 0
  listeners.clear()
}
