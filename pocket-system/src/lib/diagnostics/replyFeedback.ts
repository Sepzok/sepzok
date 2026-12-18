/**
 * Feedback for one AI reply (不满意 / 举报 under a bubble).
 * Builds the prefill the feedback form opens with. The user can still edit it
 * before sending; the reply text stays in the message so ops can read it.
 */

import { t } from '../i18n/runtime.ts'
import { USER_FEEDBACK_REPORT_CATEGORIES } from './userFeedback.ts'
import {
  requestOpenUserFeedback,
  type UserFeedbackPrefill,
} from './screenshotFeedback.ts'
import type { FeedbackDiagnosticSurface } from './feedbackDiagnosticSurface.ts'

export const REPLY_FEEDBACK_QUOTE_MAX = 600
export const REPLY_FEEDBACK_QUESTION_MAX = 300

export interface ReplyFeedbackInput {
  /** Text of the AI reply the user is reacting to. */
  reply: string
  /** The user message that prompted it, when the caller has it. */
  question?: string
  /** Node chat session, so the form can attach it. */
  sessionId?: string
  /** Studio / app chat scope; auto-attaches that app’s session when present. */
  appId?: string
}

function clip(raw: string, max: number): string {
  const text = String(raw || '').trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function buildBody(tag: string, input: ReplyFeedbackInput): string {
  const lines = [tag]
  const question = clip(input.question ?? '', REPLY_FEEDBACK_QUESTION_MAX)
  if (question) lines.push(`${t('chat.reply.feedback.questionLabel')}${question}`)
  lines.push(`${t('chat.reply.feedback.replyLabel')}${clip(input.reply, REPLY_FEEDBACK_QUOTE_MAX)}`)
  return lines.join('\n')
}

/** 不满意：归到「遇到问题」，正文带上问题和回复原文。 */
export function buildReplyDislikePrefill(input: ReplyFeedbackInput): UserFeedbackPrefill {
  return {
    category: 'problem',
    message: buildBody(t('chat.reply.feedback.dislikeTag'), input),
  }
}

/**
 * 举报：只提供生成内容相关的类别，默认「生成内容不当」。
 * 不回退到「遇到问题」，举报不混进一般反馈。
 */
export function buildReplyReportPrefill(input: ReplyFeedbackInput): UserFeedbackPrefill {
  return {
    category: 'generation',
    message: buildBody(t('chat.reply.feedback.reportTag'), input),
    chipCategories: USER_FEEDBACK_REPORT_CATEGORIES,
    notice: t('chat.reply.feedback.reportDeadline'),
  }
}

export function requestReplyDislikeFeedback(
  input: ReplyFeedbackInput & { diagnosticSurface?: FeedbackDiagnosticSurface },
): void {
  const locate = input.diagnosticSurface
  requestOpenUserFeedback({
    source: 'session',
    sessionId: input.sessionId,
    appId: input.appId,
    diagnosticSurface: locate,
    diagnosticIntent: locate ? 'reply_dislike' : undefined,
    prefill: locate
      ? { category: 'problem', message: '' }
      : buildReplyDislikePrefill(input),
  })
}

export function requestReplyReportFeedback(
  input: ReplyFeedbackInput & { diagnosticSurface?: FeedbackDiagnosticSurface },
): void {
  const locate = input.diagnosticSurface
  requestOpenUserFeedback({
    source: 'session',
    sessionId: input.sessionId,
    appId: input.appId,
    diagnosticSurface: locate,
    diagnosticIntent: locate ? 'reply_report' : undefined,
    prefill: locate
      ? {
          category: 'generation',
          message: '',
          chipCategories: USER_FEEDBACK_REPORT_CATEGORIES,
          notice: t('chat.reply.feedback.reportDeadline'),
        }
      : buildReplyReportPrefill(input),
  })
}

/** Nearest user turn before `index`, or '' when there is none. */
export function questionBefore(
  turns: readonly { role: string; content: string }[],
  index: number,
): string {
  for (let i = Math.min(index, turns.length) - 1; i >= 0; i -= 1) {
    const turn = turns[i]
    if (turn && turn.role === 'user') return turn.content
  }
  return ''
}
