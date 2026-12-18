import type { ShowcaseOpenSource } from './companionShowcase.ts'

/**
 * Next create companion open is tagged system (auto reveal) or manual
 * (bubble / foot). Defaults to manual so unmarked clicks never auto-collapse.
 */
let pending: ShowcaseOpenSource = 'manual'

export function setCreatePageOpenSource(source: ShowcaseOpenSource): void {
  pending = source
}

export function takeCreatePageOpenSource(): ShowcaseOpenSource {
  const source = pending
  pending = 'manual'
  return source
}

export function peekCreatePageOpenSource(): ShowcaseOpenSource {
  return pending
}

/** Pending open is manual (bubble / chrome / restore), not a system showcase reveal. */
export function isManualCreatePageOpenPending(): boolean {
  return pending === 'manual'
}

/** Test helper. */
export function resetCreatePageOpenSourceForTests(): void {
  pending = 'manual'
}
