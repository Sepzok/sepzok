import type { ChatHoldState } from './chatHoldGesture.ts'
import { initialChatHoldState } from './chatHoldGesture.ts'

let state: ChatHoldState = initialChatHoldState()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishChatHoldUi(next: ChatHoldState): void {
  state = next
  emit()
}

export function readChatHoldUi(): ChatHoldState {
  return state
}

export function subscribeChatHoldUi(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function resetChatHoldUi(): void {
  state = initialChatHoldState()
  emit()
}
