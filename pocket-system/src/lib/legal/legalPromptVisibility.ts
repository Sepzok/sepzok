/**
 * Is an agreement dialog (first-run or updated) on screen right now?
 *
 * It is the one blocking dialog while it is up. Nothing else may open over
 * it — industry onboarding shows one dialog at a time, and stacking an
 * optional card over the consent card buries the consent buttons.
 */
let visible = false
const listeners = new Set<() => void>()

export function publishLegalPromptVisible(next: boolean): void {
  if (visible === next) return
  visible = next
  for (const listener of listeners) listener()
}

export function readLegalPromptVisible(): boolean {
  return visible
}

export function subscribeLegalPromptVisible(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Tests only: drop the module state between cases. */
export function resetLegalPromptVisibleForTests(): void {
  visible = false
  listeners.clear()
}
