import {
  type UserFeedbackPackCategory,
  clipFeedbackMessage,
} from './userFeedback.ts'
import {
  type FeedbackDiagnosticSurface,
  isFeedbackDiagnosticSurface,
} from './feedbackDiagnosticSurface.ts'
import { parseFeedbackDiagnosticCode } from './feedbackDiagnosticCode.ts'
import { diagnosticChannelId } from './diagnosticContext.ts'

export const FEEDBACK_LOCATE_FORMAT = 'pocket-feedback-locate-v1' as const

export type FeedbackLocateIntent =
  | 'submit_feedback'
  | 'reply_dislike'
  | 'reply_report'
  | 'studio_repair'

const FORBIDDEN_LOCATE_KEYS = new Set([
  'session',
  'messages',
  'screenshot',
  'images',
  'llmTrace',
  'files',
  'prompt',
  'transcript',
  'conversation',
])

export interface FeedbackLocatePack {
  format: typeof FEEDBACK_LOCATE_FORMAT
  diagnosticCode: string
  diagnosticCodeIssuedAt: string
  surface: FeedbackDiagnosticSurface
  intent: FeedbackLocateIntent
  errorCode: string | null
  appVersion: string
  channel: string
  submittedAt: string
  category: UserFeedbackPackCategory
  message: string
}

export function assertFeedbackLocatePackClean(pack: Record<string, unknown>): void {
  for (const key of Object.keys(pack)) {
    if (FORBIDDEN_LOCATE_KEYS.has(key)) {
      throw new Error(`forbidden_field:${key}`)
    }
  }
}

export function buildFeedbackLocatePack(input: {
  diagnosticCode: string
  diagnosticCodeIssuedAt: number
  surface: FeedbackDiagnosticSurface
  intent: FeedbackLocateIntent
  errorCode?: string | null
  appVersion: string
  category: UserFeedbackPackCategory
  message: string
  submittedAt?: number
}): FeedbackLocatePack {
  const parsed = parseFeedbackDiagnosticCode(input.diagnosticCode)
  if (!parsed.ok) throw new Error((parsed as { code: string }).code)
  if (!isFeedbackDiagnosticSurface(input.surface)) throw new Error('bad_surface')
  const submittedAt = input.submittedAt ?? Date.now()
  const pack: FeedbackLocatePack = {
    format: FEEDBACK_LOCATE_FORMAT,
    diagnosticCode: parsed.formatted,
    diagnosticCodeIssuedAt: new Date(input.diagnosticCodeIssuedAt).toISOString(),
    surface: input.surface,
    intent: input.intent,
    errorCode: input.errorCode?.trim() || null,
    appVersion: input.appVersion.trim(),
    channel: diagnosticChannelId(),
    submittedAt: new Date(submittedAt).toISOString(),
    category: input.category,
    message: clipFeedbackMessage(input.message),
  }
  assertFeedbackLocatePackClean({ ...pack })
  if (!pack.message) throw new Error('message_required')
  if (!pack.appVersion) throw new Error('app_version_required')
  return pack
}

export function isFeedbackLocatePack(pack: unknown): pack is FeedbackLocatePack {
  return (
    typeof pack === 'object' &&
    pack != null &&
    (pack as FeedbackLocatePack).format === FEEDBACK_LOCATE_FORMAT
  )
}