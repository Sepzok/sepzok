/**
 * Map technical errors to short non-technical UI copy.
 * Full detail is for expand/copy on the same surface, and the issue journal.
 */

import { isPointsUnavailableError } from '../cloud/pointsSpendGuard.ts'
import { isSocketAbortText } from '../chatClientTransient.ts'
import { isSpeechEngineNotReadyText } from '../speech/engineNotReady.ts'
import { t } from '../i18n/runtime.ts'
import type { IssueKind, IssueLevel } from './issueJournal.ts'
import {
  isAbortLike,
  reportProcessError,
  type ReportProcessErrorContext,
} from './reportProcessError.ts'

export type SoftErrorContext = {
  kind?: IssueKind
  level?: IssueLevel
  appId?: string
  appName?: string
  tags?: string[]
  /** When set, UI shows this instead of the technical Error.message. */
  uiMessage?: string
  /** When false, skip journal write (already recorded). Default true. */
  record?: boolean
  /** When false, skip auto-upload after journal write. Default true. */
  autoUpload?: boolean
}

export const TECHNICAL_ERROR_DETAIL_MAX = 8 * 1024

function technicalText(err: unknown): string {
  if (err instanceof Error) return err.message || err.name || 'Error'
  return String(err ?? '')
}

function attachedErrorDetail(err: unknown): string {
  if (!err || typeof err !== 'object' || !('detail' in err)) return ''
  const extra = (err as { detail?: unknown }).detail
  return typeof extra === 'string' ? extra.trim() : ''
}

/** Technical payload for expand/copy. Prefers attached detail over minified stacks. */
export function technicalErrorDetail(err: unknown): string {
  const extra = attachedErrorDetail(err)
  let raw = ''
  if (extra) {
    const msg = err instanceof Error ? (err.message || err.name || '').trim() : ''
    raw = msg && extra !== msg ? `${msg}\n${extra}` : extra
  } else if (err instanceof Error) {
    const stack = err.stack?.trim()
    const msg = (err.message || err.name || 'Error').trim()
    raw = stack && stack !== msg ? stack : msg
  } else {
    raw = String(err ?? '').trim()
  }
  if (raw.length > TECHNICAL_ERROR_DETAIL_MAX) {
    return raw.slice(0, TECHNICAL_ERROR_DETAIL_MAX)
  }
  return raw
}

function isPocketSessionExpiredText(raw: string): boolean {
  return (
    /会话无效或已过期|登录已过期|sessionExpired/i.test(raw) ||
    /sign-in expired|session (?:is )?(?:invalid|expired)/i.test(raw)
  )
}

function isNeedAiText(raw: string): boolean {
  // Do not match bare HTTP 401/403 — package download / LAN failures use those
  // statuses and must stay in the network bucket (see isNetworkText).
  return (
    /api.?key|apiKey|missingApiKey|missingBaseUrl|Base URL|base.?url/i.test(
      raw,
    ) ||
    /unauthorized|认证失败|Bearer|invalid.?token|expired.?token/i.test(raw) ||
    /(?:HTTP\s*)?(?:401|403).*(?:API|Key|token|认证|unauthorized)|(?:API|Key|token|认证|unauthorized).*(?:401|403)/i.test(
      raw,
    ) ||
    /loginRequired|proxyCloudDisabled|请先.*配置|请先.*连上|请先.*连接|连上 AI|连接 AI|Connect AI/i.test(
      raw,
    ) ||
    /需要登录/i.test(raw) ||
    /missingModel|填写模型|API Key|缺少.*key/i.test(raw) ||
    /官方 AI.*未启用|线上服务未启用.*AI/i.test(raw)
  )
}

/** Signed-in Sepzok account quota (not upstream vendor billing). */
function isOfficialAiUserQuotaText(raw: string): boolean {
  return (
    (/"error"\s*:\s*"quota_exceeded"/i.test(raw) ||
      /当前账号的官方 AI 已用完|本月官方 AI 点数已用完|你的官方 AI 已经用完了|当前账号的官方 AI 额度已用完|Sepzok LLM 额度不足/.test(
        raw,
      ) ||
      /Official AI on this account has been used up|This month.s official AI points are used up|You.ve used up official AI|This account.s official AI quota is used up/i.test(
        raw,
      )) &&
    !/official_ai_upstream_quota|并非当前账号已用完|不是你的账号用完了|not because your account|not yours/i.test(
      raw,
    )
  )
}

/** Upstream vendor / CloudBase AI billing or quota — not this Sepzok account. */
function isOfficialAiUpstreamQuotaText(raw: string): boolean {
  return (
    /official_ai_upstream_quota/i.test(raw) ||
    /并非当前账号已用完|是官方 AI 这边暂时用不了|官方 AI 服务暂时额度不足|不是你的账号用完了/.test(
      raw,
    ) ||
    /not because your account has been used up|unavailable on our side, not yours|Official AI is temporarily out of service quota/i.test(
      raw,
    )
  )
}

/** Official Sepzok LLM proxy disconnect / timeout (not generic wifi flake). */
function isOfficialAiProxyText(raw: string): boolean {
  return (
    /llmProxyConnectFailed|无法连接 Sepzok LLM 代理|Cannot reach Sepzok LLM proxy|无法连接官方 AI|Cannot reach Official AI/i.test(
      raw,
    ) ||
    /official_ai_timeout/i.test(raw) ||
    /官方 AI.*(超时|中断|不可达)|Official AI.*(timeout|timed out|interrupted)/i.test(
      raw,
    )
  )
}

/** Server could not parse the official AI body (gzip / gateway mismatch). */
function isOfficialAiBadBodyText(raw: string): boolean {
  return (
    /需要 JSON body/i.test(raw) ||
    /official_ai_bad_body/i.test(raw) ||
    /llm_error.*JSON body|JSON body.*llm_error/i.test(raw) ||
    /503 Service Temporarily Unavailable/i.test(raw)
  )
}

/** CloudBase text-type 100KB cap — gateway 413 / Failed to fetch on large Agent bodies. */
function isOfficialAiPayloadText(raw: string): boolean {
  return (
    /official_ai_payload_too_large|llmProxyPayloadTooLarge/i.test(raw) ||
    /EXCEED_MAX_PAYLOAD_SIZE/i.test(raw) ||
    /官方 AI 请求过大|Official AI request is too large/i.test(raw) ||
    /这次对话太长，官方 AI|too long for official AI/i.test(raw) ||
    /本次请求未能发送|这次没发出去|没发出去|发送失败|The request could not be sent|did not go through/i.test(
      raw,
    )
  )
}

/** Multimodal / vision payload too large or rejected (not generic network). */
function isImagePayloadText(raw: string): boolean {
  return (
    /图片过大|识图请求失败|image too large|vision.*(fail|reject|too large)/i.test(
      raw,
    ) ||
    /上游 LLM HTTP\s*413|HTTP\s*413.*(?:image|图片|vision|识图|payload)/i.test(
      raw,
    ) ||
    /(?:payload_too_large|request.*(entity|body).*too large).*(?:image|图片|llm|chat)/i.test(
      raw,
    ) ||
    /Request Entity Too Large/i.test(raw)
  )
}

/** On-device speech engine not installed or not loaded. */
function isSpeechEngineText(raw: string): boolean {
  return isSpeechEngineNotReadyText(raw)
}

/** Speech ASR wire body over CloudBase / server limit. */
function isSpeechAsrPayloadText(raw: string): boolean {
  return (
    /speechAsrPayloadTooLarge|speech_payload_too_large/i.test(raw) ||
    /语音识别请求过大|这段语音太长|speech request is too large|clip is too long/i.test(
      raw,
    )
  )
}

/** Diagnostic intake pack over server limit. */
function isDiagnosticPayloadText(raw: string): boolean {
  return (
    /诊断包超过|诊断包过大/i.test(raw) ||
    /diagnostic.*(too large|pack|payload)/i.test(raw) ||
    (/payload_too_large/i.test(raw) && /诊断|diagnostic/i.test(raw))
  )
}

/** Device IndexedDB / localStorage quota — not official-AI account quota. */
function isStorageQuotaError(err: unknown, raw: string): boolean {
  if (err && typeof err === 'object' && 'name' in err) {
    if (/QuotaExceeded/i.test(String((err as { name: unknown }).name))) {
      return true
    }
  }
  return (
    /QuotaExceeded/i.test(raw) ||
    /The quota has been exceeded/i.test(raw) ||
    /存储空间不足|本机存储.*满|IndexedDB.*quota/i.test(raw)
  )
}

function isNetworkText(raw: string): string | null {
  if (isSocketAbortText(raw)) {
    return 'network'
  }
  if (
    /network|fetch failed|Failed to fetch|ECONN|ENOTFOUND|EAI_AGAIN/i.test(raw)
  ) {
    return 'network'
  }
  if (/超时|timeout|offline|离线|ERR_NETWORK|ERR_INTERNET/i.test(raw)) {
    return 'network'
  }
  if (/CORS|cors|跨域/i.test(raw)) {
    return 'network'
  }
  if (/HTTP\s*(408|429|502|503|504)\b/i.test(raw)) {
    return 'network'
  }
  if (/gateway.*(fail|error|unreachable|timeout)|网关.*(失败|超时|不可用)/i.test(raw)) {
    return 'network'
  }
  if (/无法连接|connectFailed|connection refused/i.test(raw)) {
    return 'network'
  }
  if (/线上服务错误|download.*HTTP|下载失败|CloudNotConfigured/i.test(raw)) {
    return 'network'
  }
  return null
}

function isBridgeOrRuntimeJargon(raw: string): boolean {
  return (
    /SepzokAndroid|__sepzokHostBridge|host.?bridge|bridgeUnavailable|bridgeInvalid/i.test(
      raw,
    ) ||
    /\bnpm\b|node_modules|ESM|import map|Vite|webpack/i.test(raw) ||
    /MCP|token.*(bridge|host)|alertRpc/i.test(raw) ||
    /CloudBase|cloudbase|gateway sync|网关/i.test(raw)
  )
}

/**
 * True when a soft line is the account-points-used-up line that softErrorMessage
 * returns for code quota_exceeded. Chat sinks keep only the soft string, so they
 * compare against that one catalog key rather than re-matching raw text.
 */
export function isUserQuotaSoftMessage(message: string): boolean {
  return message === t('errors.soft.officialAiUserQuota')
}

/** Soft user-facing line for agent / preview / shell failures. */
export function softErrorMessage(err: unknown): string {
  const raw = technicalText(err).trim()
  if (!raw) return t('errors.soft.generic')

  if (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  ) {
    return t('errors.soft.stopped')
  }
  if (!isSocketAbortText(raw) && /已停止|\bstopped\b/i.test(raw)) {
    return t('errors.soft.stopped')
  }

  if (err instanceof Error && err.name === 'StudioHarnessResolveError') {
    return err.message
  }

  if (err instanceof Error && err.name === 'OnDeviceLlmError' && err.message.trim()) {
    return err.message.trim()
  }

  if (isPointsUnavailableError(err)) {
    return t('errors.soft.officialAiUserQuota')
  }

  if (/\bidea_parse\b/.test(raw)) {
    return t('errors.soft.ideaParse')
  }

  if (/empty_reply|没有说出内容|did not say anything|No reply\. Please try again/i.test(raw)) {
    return t('errors.soft.emptyModelReply')
  }

  if (/\bnot_loaded\b|设备内模型还没准备好/.test(raw)) {
    return t('errors.soft.ondeviceNotReady')
  }

  // Official LLM proxy payload (100KB text cap) — before timeout / network.
  if (isOfficialAiPayloadText(raw)) {
    return t('errors.soft.officialAiPayloadTooLarge')
  }

  // Account quota vs upstream quota — before HTTP 402/503 fall into generic/network.
  if (isOfficialAiUserQuotaText(raw)) {
    return t('errors.soft.officialAiUserQuota')
  }
  if (isOfficialAiUpstreamQuotaText(raw)) {
    return t('errors.soft.officialAiUpstreamQuota')
  }

  // Official LLM body parse failure — before generic network (often Failed to fetch).
  if (isOfficialAiBadBodyText(raw)) {
    return t('errors.soft.officialAiUnavailable')
  }

  // Official LLM proxy timeout/disconnect — before generic network soft copy.
  if (isOfficialAiProxyText(raw)) {
    return t('errors.soft.officialAiTimeout')
  }

  // Vision / diagnostic payload size — before generic network (413 often looks
  // like a fetch failure in soft copy otherwise).
  if (isDiagnosticPayloadText(raw)) {
    return t('errors.soft.diagnosticTooLarge')
  }
  if (isSpeechAsrPayloadText(raw)) {
    return t('errors.soft.speechAsrTooLarge')
  }
  if (isSpeechEngineText(raw)) {
    return t('errors.soft.speechEngineNotReady')
  }
  if (isImagePayloadText(raw)) {
    return t('errors.soft.imageTooLarge')
  }

  if (isStorageQuotaError(err, raw)) {
    return t('errors.soft.storageFull')
  }

  // Download / cloud / gateway network first — before AI-auth (avoids mapping
  //「下载失败 HTTP 403」to「连上 AI」).
  if (isNetworkText(raw)) {
    return t('errors.soft.network')
  }

  // Sepzok login expired — ask to sign in, not to check an API Key.
  if (isPocketSessionExpiredText(raw)) {
    return t('errors.cloud.sessionExpired')
  }

  // Auth / AI config → needAi (before generic HTTP / not-found).
  if (isNeedAiText(raw)) {
    return t('errors.soft.needAi')
  }

  // Bridge / npm / host jargon → generic (never leak technical source text).
  if (isBridgeOrRuntimeJargon(raw)) {
    return t('errors.soft.generic')
  }

  // Remaining HTTP statuses (after auth/network buckets).
  if (/HTTP\s*\d{3}/i.test(raw)) {
    return t('errors.soft.generic')
  }

  if (/not found|找不到|不存在/i.test(raw)) {
    return t('errors.soft.notFound')
  }

  return t('errors.soft.generic')
}

/**
 * Record technical detail in the journal and return a soft UI string.
 */
export function recordAndSoftMessage(
  err: unknown,
  ctx: SoftErrorContext = {},
): string {
  const detail = technicalText(err).trim()
  if (ctx.record !== false && !isAbortLike(err)) {
    const reportCtx: ReportProcessErrorContext = {
      kind: ctx.kind ?? 'manual',
      level: ctx.level ?? 'error',
      appId: ctx.appId,
      appName: ctx.appName,
      tags: ctx.tags ?? ['soft-surface'],
      skipAutoUpload: ctx.autoUpload === false,
    }
    try {
      reportProcessError(detail ? err : 'unknown error', reportCtx)
    } catch {
      // Journal persist must never replace the soft UI string path.
    }
  }
  return softErrorMessage(err)
}

export type SoftErrorParts = {
  message: string
  detail: string
}

/** Journal the technical error and return soft UI copy plus expandable detail. */
export function recordAndSoftParts(
  err: unknown,
  ctx: SoftErrorContext = {},
): SoftErrorParts {
  const message = recordAndSoftMessage(err, ctx)
  const detail = technicalErrorDetail(err)
  return {
    message,
    detail: detail && detail !== message ? detail : '',
  }
}

/**
 * Journal the technical error and keep the original UI string.
 * Use when settings already have a specific line and 运行记录 still needs the cause.
 */
export function recordAndKeepMessage(
  err: unknown,
  fallback: string,
  ctx: SoftErrorContext = {},
): string {
  const fromErr =
    err instanceof Error
      ? err.message.trim()
      : typeof err === 'string'
        ? err.trim()
        : ''
  const shown =
    ctx.uiMessage?.trim() || fromErr || fallback.trim() || t('errors.soft.generic')
  if (ctx.record !== false && !isAbortLike(err)) {
    const reportCtx: ReportProcessErrorContext = {
      kind: ctx.kind ?? 'host',
      level: ctx.level ?? 'error',
      appId: ctx.appId,
      appName: ctx.appName,
      tags: ctx.tags ?? ['settings'],
      skipAutoUpload: ctx.autoUpload === false,
    }
    try {
      reportProcessError(fromErr || shown, reportCtx)
    } catch {
      // Journal persist must never replace the settings error path.
    }
  }
  return shown
}
