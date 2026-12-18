/**
 * One title rule for help list, local sent log, Ops schedule, and cloud mine.
 * Never use the feedback category as a headline.
 */

export const FEEDBACK_LIST_TITLE_MAX = 40

export type FeedbackListTitleInput = {
  title?: string | null
  sessionAppName?: string | null
  message?: string | null
}

function clipTitle(raw: string, max = FEEDBACK_LIST_TITLE_MAX): string {
  const text = raw.replace(/\s+/g, ' ').trim()
  if (!text) return ''
  if (text.length <= max) return text
  return text.slice(0, max).trim()
}

function firstMessageLine(message: string | null | undefined): string {
  return String(message || '')
    .split(/\n/)
    .map((line) => line.trim())
    .find(Boolean) || ''
}

/** pack.title → session.appName → first line of the body. Never category. */
export function resolveFeedbackListTitle(input: FeedbackListTitleInput): string {
  const packed = clipTitle(String(input.title || ''))
  if (packed) return packed
  const app = clipTitle(String(input.sessionAppName || ''))
  if (app) return app
  return clipTitle(firstMessageLine(input.message))
}
