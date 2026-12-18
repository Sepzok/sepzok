import type { AppFileMap } from '../../types.ts'
import { hasPreviewableCreateLayout } from './createLayout.ts'

/** Studio create peek scene uses live run storage, not `::preview`. */
export type CreateUnderlayStorageMode = 'live' | 'preview'

export function shouldUseCreateRunUnderlay(input: {
  showCreateGuide: boolean
  previewStack: string
}): boolean {
  if (!input.showCreateGuide) return false
  /** Preview page device frame still uses the `::preview` trial runner. */
  if (input.previewStack === 'framed') return false
  return true
}

/**
 * Peek band under an open create sheet: show live run but block interaction
 * and host-side persistence. Fullscreen run (sheet hidden via CSS) is interactive.
 */
export function createRunUnderlayPeekFrozen(input: {
  showCreateSheet: boolean
  previewStack: string
}): boolean {
  if (!input.showCreateSheet) return false
  if (input.previewStack === 'fullscreen') return false
  return true
}

export function isCreateRunUnderlayReady(input: {
  files: AppFileMap | null | undefined
  previewUsableLatch: boolean
}): boolean {
  if (input.previewUsableLatch) return true
  return hasPreviewableCreateLayout(input.files)
}

export function createRunUnderlayInert(input: {
  showCreateSheet: boolean
  previewStack: string
}): boolean {
  return createRunUnderlayPeekFrozen(input)
}

/** Stable React key / data identity: hot file updates must not remount the host. */
export function createRunUnderlayContainerKey(appId: string): string {
  return `create-run-underlay:${appId}`
}

export function resolveCreateUnderlayStorageMode(
  useLiveRun: boolean,
): CreateUnderlayStorageMode {
  return useLiveRun ? 'live' : 'preview'
}