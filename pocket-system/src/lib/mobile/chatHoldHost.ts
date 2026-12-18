/**
 * Host bridge for chat-hold: open destinations + start listen sinks.
 */

import type { ChatHoldTarget } from './chatHoldGesture.ts'

export type ChatHoldHostHandlers = {
  /** Return false when the destination did not open, so the home sheet springs back. */
  openTarget: (target: ChatHoldTarget) => boolean
  /** Scoped hold listen. Root (`kind: 'voice'`) does not start a session. */
  startVoiceListen: () => void
  endVoiceListen: () => void
  /** Studio create-sheet composer listen for appId. */
  startStudioListen: (appId: string) => void
  endStudioListen: () => void
  onScopeError?: (reason: string) => void
}

let handlers: ChatHoldHostHandlers | null = null

export function bindChatHoldHost(next: ChatHoldHostHandlers | null): void {
  handlers = next
}

export function readChatHoldHost(): ChatHoldHostHandlers | null {
  return handlers
}

export function chatHoldOpenTarget(target: ChatHoldTarget): boolean {
  return handlers?.openTarget(target) ?? false
}

export function chatHoldStartListen(target: ChatHoldTarget): void {
  if (target.kind === 'app') {
    handlers?.startStudioListen(target.appId)
    return
  }
  if (target.kind === 'voice') return
  handlers?.startVoiceListen()
}

export function chatHoldEndListen(target: ChatHoldTarget): void {
  if (target.kind === 'app') {
    handlers?.endStudioListen()
    return
  }
  handlers?.endVoiceListen()
}
