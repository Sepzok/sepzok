import type { CreatePreviewMode } from './createPreviewStack.ts'

export type StudioStatusBarAction = 'apply' | 'restoreHost' | 'idle'

/** Light-app themeColor only when the app fills the screen. */
export function shouldApplyStudioAppStatusBar(input: {
  applyAppChrome: boolean
  sessionActive: boolean
  previewStack: CreatePreviewMode
}): boolean {
  return (
    input.applyAppChrome &&
    input.sessionActive &&
    input.previewStack === 'fullscreen'
  )
}

/**
 * Parked Studio stays mounted (`shouldMountStudioSession` is always true).
 * Background sessions must not clear RunView chrome.
 */
export function resolveStudioStatusBarAction(input: {
  applyAppChrome: boolean
  sessionActive: boolean
  previewStack: CreatePreviewMode
}): StudioStatusBarAction {
  if (shouldApplyStudioAppStatusBar(input)) return 'apply'
  if (input.sessionActive) return 'restoreHost'
  return 'idle'
}
