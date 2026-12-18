import type { HostChatSendPayload } from '../../components/HostChatThreadFrame.tsx'

export type HostChatComposerBridgeState = {
  send: (payload: HostChatSendPayload) => void
  busy: boolean
  blocked: boolean
  allowMedia: boolean
}

let bridge: HostChatComposerBridgeState | null = null
/** One outbound payload waiting for the chat page bridge (home-strip send). */
let pendingSend: HostChatSendPayload | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function flushPending(target: HostChatComposerBridgeState): void {
  if (target.blocked) return
  const payload = pendingSend
  if (!payload) return
  pendingSend = null
  target.send(payload)
}

export function registerHostChatComposerBridge(
  next: HostChatComposerBridgeState | null,
): void {
  bridge = next
  // Keep pending across unregister (Strict Mode / remount) and while blocked.
  // Only clear after a non-blocked send.
  if (next) flushPending(next)
  emit()
}

/** Queue a send until the conversation page registers its bridge. */
export function queueHostChatPendingSend(payload: HostChatSendPayload): void {
  pendingSend = payload
  if (bridge) flushPending(bridge)
}

export function readHostChatPendingSend(): HostChatSendPayload | null {
  return pendingSend
}

/** Test helper — drop any leftover queued send. */
export function clearHostChatPendingSend(): void {
  pendingSend = null
}

export function readHostChatComposerBridge(): HostChatComposerBridgeState | null {
  return bridge
}

export function subscribeHostChatComposerBridge(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}