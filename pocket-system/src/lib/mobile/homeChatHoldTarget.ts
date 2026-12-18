/**
 * Peer space-menu can override what the home chat dock's hold opens
 * (parent folder / root). Default `kind: 'voice'` opens blank VoiceChat, not the chats list.
 */

import type { ChatHoldTarget } from './chatHoldGesture.ts'

const DEFAULT: ChatHoldTarget = { kind: 'voice' }

let target: ChatHoldTarget = DEFAULT
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishHomeChatHoldTarget(next: ChatHoldTarget | null): void {
  target = next ?? DEFAULT
  emit()
}

export function readHomeChatHoldTarget(): ChatHoldTarget {
  return target
}

export function subscribeHomeChatHoldTarget(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
