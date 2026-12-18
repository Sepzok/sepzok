/**
 * After chat-hold releases in the Studio input hit, arm the create-sheet mic.
 */

let pending = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function requestStudioComposerVoiceArm(): void {
  pending = true
  emit()
}

export function takeStudioComposerVoiceArm(): boolean {
  if (!pending) return false
  pending = false
  emit()
  return true
}

export function peekStudioComposerVoiceArm(): boolean {
  return pending
}

export function subscribeStudioComposerVoiceArm(
  listener: () => void,
): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function clearStudioComposerVoiceArm(): void {
  pending = false
  emit()
}
