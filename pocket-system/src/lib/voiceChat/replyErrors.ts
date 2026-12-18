/**
 * Classify voice-chat reply failures into stable reason codes + user copy.
 */
import { ApiConfigError, ApiRequestError, humanizeHttpError } from '../chatClient.ts'
import {
  CloudApiError,
  CloudNotConfiguredError,
} from '../cloud/commercial-core.ts'
import { OFFICIAL_AI_TIMEOUT_CODE } from '../cloud/llm.ts'
import {
  isPointsUnavailableError,
  type PointsUnavailableError,
} from '../cloud/pointsSpendGuard.ts'
import type { PointsGateSnapshot } from '../cloud/pointsGate.ts'
import { isCloudSessionUnauthorizedBody } from '../cloud/sessionAuth.ts'
import { reportProcessError, isAbortLike } from '../diagnostics/reportProcessError.ts'
import { softErrorMessage } from '../diagnostics/userFacingError.ts'
import { t } from '../i18n/runtime.ts'

export type VoiceChatReplyReasonCode =
  | 'route_unavailable'
  | 'image_needs_online'
  | 'reply_empty'
  | 'login_required'
  | 'need_ai'
  | 'quota_exhausted'
  | 'official_upstream_quota'
  | 'official_unavailable'
  | 'official_timeout'
  | 'network'
  | 'region_unavailable'
  | 'aborted'
  | 'generic'

export type VoiceChatFailureAction = 'retry' | 'login' | 'quota' | 'none'

export type VoiceChatFailure = {
  message: string
  reason: VoiceChatReplyReasonCode
  action: VoiceChatFailureAction
  gateSnapshot?: PointsGateSnapshot
}

export class VoiceChatReplyError extends Error {
  readonly reason: VoiceChatReplyReasonCode
  readonly action: VoiceChatFailureAction
  /** Legacy bucket for guards that only need coarse shape. */
  readonly code: 'unavailable' | 'empty' | 'failed'

  constructor(
    reason: VoiceChatReplyReasonCode,
    message: string,
    action: VoiceChatFailureAction,
  ) {
    super(message)
    this.name = 'VoiceChatReplyError'
    this.reason = reason
    this.action = action
    this.code =
      reason === 'route_unavailable' || reason === 'image_needs_online'
        ? 'unavailable'
        : reason === 'reply_empty'
          ? 'empty'
          : 'failed'
  }

  toFailure(): VoiceChatFailure {
    return {
      message: this.message,
      reason: this.reason,
      action: this.action,
    }
  }
}

function actionForReason(reason: VoiceChatReplyReasonCode): VoiceChatFailureAction {
  if (reason === 'login_required') return 'login'
  if (reason === 'quota_exhausted') return 'quota'
  if (
    reason === 'region_unavailable' ||
    reason === 'aborted' ||
    reason === 'route_unavailable' ||
    reason === 'image_needs_online' ||
    reason === 'need_ai'
  ) {
    return 'none'
  }
  return 'retry'
}

function fromPointsGate(err: PointsUnavailableError): VoiceChatReplyError {
  if (err.snapshot.state === 'loggedOut') {
    return new VoiceChatReplyError(
      'login_required',
      t('errors.cloud.loginRequiredForLlm'),
      'login',
    )
  }
  return new VoiceChatReplyError(
    'quota_exhausted',
    t('errors.soft.officialAiUserQuota'),
    'quota',
  )
}

function reasonFromApiBody(status: number, body: string): VoiceChatReplyReasonCode | null {
  if (
    /"error"\s*:\s*"quota_exceeded"/i.test(body) ||
    /当前账号的官方 AI 额度已用完|Sepzok LLM 额度不足/.test(body)
  ) {
    return 'quota_exhausted'
  }
  if (/official_ai_upstream_quota/i.test(body)) {
    return 'official_upstream_quota'
  }
  if (
    /official_ai_timeout/i.test(body) ||
    /官方 AI 响应超时|Official AI timed out/i.test(body)
  ) {
    return 'official_timeout'
  }
  if (isNginxUnavailablePattern(body)) {
    return 'official_unavailable'
  }
  if (status === 401 || status === 403) {
    if (isCloudSessionUnauthorizedBody(body)) return 'login_required'
  }
  if (/"error"\s*:\s*"region_unavailable"/i.test(body)) {
    return 'region_unavailable'
  }
  if (status === 0 || /Failed to fetch|fetch failed/i.test(body)) {
    return 'network'
  }
  if (status === 429 || status >= 500) {
    return 'official_unavailable'
  }
  return null
}

function isNginxUnavailablePattern(body: string): boolean {
  return /503 Service Temporarily Unavailable|official_ai_bad_body/i.test(body)
}

function reasonFromSoftMessage(message: string): VoiceChatReplyReasonCode {
  const pairs: Array<[string, VoiceChatReplyReasonCode]> = [
    [t('errors.soft.officialAiUserQuota'), 'quota_exhausted'],
    [t('errors.soft.officialAiUpstreamQuota'), 'official_upstream_quota'],
    [t('errors.soft.officialAiUnavailable'), 'official_unavailable'],
    [t('errors.soft.officialAiTimeout'), 'official_timeout'],
    [t('errors.soft.network'), 'network'],
    [t('errors.cloud.sessionExpired'), 'login_required'],
    [t('errors.cloud.loginRequiredForLlm'), 'login_required'],
    [t('errors.soft.needAi'), 'need_ai'],
    [t('errors.chat.missingApiKey'), 'need_ai'],
    [t('errors.chat.missingModel'), 'need_ai'],
    [t('errors.soft.emptyModelReply'), 'reply_empty'],
    [t('voiceChat.reply.empty'), 'reply_empty'],
    [t('errors.soft.stopped'), 'aborted'],
  ]
  for (const [line, reason] of pairs) {
    if (message === line) return reason
  }
  return 'generic'
}

function recordVoiceChatFailure(err: unknown, reason: VoiceChatReplyReasonCode): void {
  try {
    reportProcessError(err, {
      kind: 'host',
      level: 'error',
      tags: ['voice-chat', `voice-chat-reason:${reason}`],
    })
  } catch {
    // Journal must not block the voice UI path.
  }
}

export function toVoiceChatReplyError(err: unknown): VoiceChatReplyError {
  if (err instanceof VoiceChatReplyError) return err

  if (isAbortLike(err)) {
    return new VoiceChatReplyError('aborted', t('errors.soft.stopped'), 'none')
  }

  if (isPointsUnavailableError(err)) {
    const mapped = fromPointsGate(err)
    recordVoiceChatFailure(err, mapped.reason)
    return mapped
  }

  if (err instanceof CloudApiError) {
    if (err.code === 'region_unavailable') {
      const mapped = new VoiceChatReplyError(
        'region_unavailable',
        err.message || t('errors.cloud.accountCloudUnavailable'),
        'none',
      )
      recordVoiceChatFailure(err, mapped.reason)
      return mapped
    }
    if (err.code === 'unauthorized' || err.status === 401) {
      const mapped = new VoiceChatReplyError(
        'login_required',
        t('errors.cloud.sessionExpired'),
        'login',
      )
      recordVoiceChatFailure(err, mapped.reason)
      return mapped
    }
    if (err.code === OFFICIAL_AI_TIMEOUT_CODE || err.code === 'official_ai_timeout') {
      const mapped = new VoiceChatReplyError(
        'official_timeout',
        t('errors.soft.officialAiTimeout'),
        'retry',
      )
      recordVoiceChatFailure(err, mapped.reason)
      return mapped
    }
    if (err.code === 'network' || err.status === 0) {
      const mapped = new VoiceChatReplyError(
        'network',
        t('errors.soft.network'),
        'retry',
      )
      recordVoiceChatFailure(err, mapped.reason)
      return mapped
    }
  }

  if (err instanceof CloudNotConfiguredError) {
    const mapped = new VoiceChatReplyError(
      'network',
      err.message,
      'retry',
    )
    recordVoiceChatFailure(err, mapped.reason)
    return mapped
  }

  if (err instanceof ApiRequestError) {
    const body = err.body ?? ''
    const status = err.status ?? 0
    const fromBody = reasonFromApiBody(status, body)
    const message =
      err.message.trim() ||
      (status ? humanizeHttpError(status, body) : t('errors.soft.network'))
    const reason = fromBody ?? reasonFromSoftMessage(message)
    const mapped = new VoiceChatReplyError(reason, message, actionForReason(reason))
    recordVoiceChatFailure(err, mapped.reason)
    return mapped
  }

  if (err instanceof ApiConfigError) {
    const message = err.message.trim() || t('errors.soft.needAi')
    const reason = reasonFromSoftMessage(message)
    const mapped = new VoiceChatReplyError(reason, message, actionForReason(reason))
    recordVoiceChatFailure(err, mapped.reason)
    return mapped
  }

  const message = softErrorMessage(err)
  const reason = reasonFromSoftMessage(message)
  const uiMessage =
    reason === 'generic' ? t('voiceChat.reply.failed') : message
  const mapped = new VoiceChatReplyError(
    reason,
    uiMessage,
    actionForReason(reason),
  )
  recordVoiceChatFailure(err, mapped.reason)
  return mapped
}