import type { CreatePageId } from './createSurfaces.ts'

export type CreatePageMotion = 'tab-forward' | 'tab-back' | 'step' | 'none'

function isDialoguePage(page: CreatePageId): boolean {
  return page === 'process'
}

/** Classify enter animation when `createPage` moves from `from` to `to`. */
export function deriveMotion(
  from: CreatePageId,
  to: CreatePageId,
): CreatePageMotion {
  if (from === to) return 'none'
  const fromDialogue = isDialoguePage(from)
  const toDialogue = isDialoguePage(to)
  if (fromDialogue !== toDialogue) {
    return toDialogue ? 'tab-back' : 'tab-forward'
  }
  return 'step'
}