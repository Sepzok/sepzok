/** Shared host voice-chat composer draft (home strip + chat page). */
import { LLM_IMAGE_MAX_COUNT } from '../llm/messageContent.ts'
import type { PickedImage } from '../pickImageFiles.ts'

let draft = ''
/** Photos waiting to ride along with the draft; one list for strip and sheet. */
let draftImages: readonly PickedImage[] = []
const listeners = new Set<() => void>()
const imageListeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function emitImages(): void {
  for (const listener of imageListeners) listener()
}

export function readHostChatDraft(): string {
  return draft
}

export function setHostChatDraft(next: string): void {
  if (draft === next) return
  draft = next
  emit()
}

export function clearHostChatDraft(): void {
  setHostChatDraft('')
  updateHostChatDraftImages(() => [])
}

export function subscribeHostChatDraft(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function readHostChatDraftImages(): readonly PickedImage[] {
  return draftImages
}

/** Apply `update` to the current list; capped at the model's image limit. */
export function updateHostChatDraftImages(
  update: (prev: readonly PickedImage[]) => readonly PickedImage[],
): void {
  const next = update(draftImages).slice(0, LLM_IMAGE_MAX_COUNT)
  if (
    next.length === draftImages.length &&
    next.every((img, i) => img === draftImages[i])
  ) {
    return
  }
  draftImages = next
  emitImages()
}

export function subscribeHostChatDraftImages(
  listener: () => void,
): () => void {
  imageListeners.add(listener)
  return () => {
    imageListeners.delete(listener)
  }
}
