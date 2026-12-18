import { ApiConfigError, ApiRequestError } from './chatClient.ts'

/** Agent 单次 completion：含首次，最多尝试次数 */
export const AGENT_TRANSIENT_MAX_ATTEMPTS = 4

/**
 * 第 1→2、2→3、3→4 次尝试前的退避（ms）。
 * 手机切网 / Wi-Fi 回连往往要好几秒；800ms→2s 会在恢复前把次数用尽。
 */
export const AGENT_TRANSIENT_BACKOFF_MS = [2000, 6000, 12000] as const

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'AbortError') return true
  return err instanceof Error && err.name === 'AbortError'
}

/** Socket RST / stale keep-alive — not a user AbortError. */
export function isSocketAbortText(raw: string): boolean {
  return (
    /Software caused connection abort/i.test(raw) ||
    /ECONNABORTED|ECONNRESET/i.test(raw) ||
    /Connection reset by peer/i.test(raw) ||
    /unexpected end of stream/i.test(raw) ||
    /net::ERR_CONNECTION_ABORTED/i.test(raw) ||
    /connection abort/i.test(raw)
  )
}

function errorBlob(err: unknown): string {
  if (err instanceof ApiRequestError) {
    return `${err.message}\n${err.body || ''}`
  }
  if (err instanceof Error) return err.message
  return String(err || '')
}

/** Android WebView / V8 heap exhaustion — shrink payload and retry, do not treat as network jitter. */
export function isHeapOomError(err: unknown): boolean {
  if (isAbortError(err)) return false
  const blob = errorBlob(err)
  if (
    err instanceof RangeError &&
    /Invalid string length|out of memory/i.test(blob)
  ) {
    return true
  }
  return (
    /Failed to allocate/i.test(blob) ||
    /target footprint/i.test(blob) ||
    /giving up on allocation/i.test(blob) ||
    /out of memory/i.test(blob)
  )
}

/** Official CloudBase / gateway body cap — shrink context and retry, do not treat as network jitter. */
export function isOfficialAiPayloadError(err: unknown): boolean {
  if (isAbortError(err)) return false
  const status = err instanceof ApiRequestError ? err.status : undefined
  const blob = errorBlob(err)
  return (
    status === 413 ||
    /official_ai_payload_too_large|EXCEED_MAX_PAYLOAD_SIZE/i.test(blob) ||
    /官方 AI 请求过大|Official AI request is too large/i.test(blob)
  )
}

/** 瞬时网络/网关错误：可自动重试；Abort / 配置错误 / 4xx（除 408/429）不可 */
export function isTransientApiError(err: unknown): boolean {
  if (isAbortError(err)) return false
  if (err instanceof ApiConfigError) return false
  const blob = errorBlob(err)
  if (isOfficialAiPayloadError(err)) {
    return false
  }
  if (
    /official_ai_timeout/i.test(blob) ||
    /官方 AI 响应超时/.test(blob) ||
    /Official AI timed out/i.test(blob)
  ) {
    return false
  }
  if (isSocketAbortText(blob)) return true
  if (!(err instanceof ApiRequestError)) return false
  if (
    /official_ai_upstream_quota/i.test(blob) ||
    /并非当前账号已用完|是官方 AI 这边暂时用不了|官方 AI 服务暂时额度不足|不是你的账号用完了/.test(
      blob,
    ) ||
    /not because your account has been used up|unavailable on our side, not yours|Official AI is temporarily out of service quota/i.test(
      blob,
    ) ||
    /"error"\s*:\s*"quota_exceeded"/i.test(blob) ||
    /当前账号的官方 AI 已用完|本月官方 AI 点数已用完|你的官方 AI 已经用完了|当前账号的官方 AI 额度已用完|Sepzok LLM 额度不足/.test(
      blob,
    )
  ) {
    return false
  }
  if (isOfficialAiPayloadError(err)) {
    return false
  }
  if (err.transient) return true
  const status = err.status
  if (status === undefined || status === null) return false
  if (status === 0 || status === 408 || status === 429) return true
  if (status >= 500 && status <= 599) return true
  return false
}

/** 可中断的 sleep；signal 已 abort 或等待中 abort 则 reject AbortError */
export function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function transientBackoffMs(failedAttempt: number): number {
  const idx = Math.max(0, failedAttempt - 1)
  return (
    AGENT_TRANSIENT_BACKOFF_MS[
      Math.min(idx, AGENT_TRANSIENT_BACKOFF_MS.length - 1)
    ] ?? 12000
  )
}

/**
 * Hard backstop for one Agent LLM turn (above official buffered read ~260s).
 * User abort on `parent` still wins immediately.
 */
export const AGENT_LLM_TURN_TIMEOUT_MS = 300_000

export function agentLlmTimeoutMessage(): string {
  return '模型响应超时，这一轮先停下。请再试一次，或把任务说得更短一些。'
}

export function composeTimeoutSignal(
  parent: AbortSignal | undefined,
  ms: number,
): { signal: AbortSignal; timedOut: () => boolean; clear: () => void } {
  const ac = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    ac.abort()
  }, ms)
  const onParent = () => {
    ac.abort()
  }
  if (parent?.aborted) {
    ac.abort()
  } else {
    parent?.addEventListener('abort', onParent)
  }
  return {
    signal: ac.signal,
    timedOut: () => timedOut,
    clear: () => {
      clearTimeout(timer)
      parent?.removeEventListener('abort', onParent)
    },
  }
}
