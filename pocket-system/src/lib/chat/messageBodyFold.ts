/**
 * Standard conversation long-body fold (not the create process-modal fold).
 */

export const MESSAGE_BODY_PREVIEW_MAX = 280
export const MESSAGE_BODY_PREVIEW_LINES = 4

export function messageBodyLineCount(content: string): number {
  return String(content || '').split('\n').length
}

export function messageBodyFold(content: string): {
  needsFold: boolean
  clampClass: 'bubble-body-clamp-4'
} {
  const text = String(content || '')
  return {
    needsFold:
      text.length > MESSAGE_BODY_PREVIEW_MAX ||
      messageBodyLineCount(text) > MESSAGE_BODY_PREVIEW_LINES,
    clampClass: 'bubble-body-clamp-4',
  }
}
