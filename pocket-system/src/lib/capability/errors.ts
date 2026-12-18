import { GatewayError } from '../gateway/client'
import type { FiberState, GatewayFailure } from './types.ts'

export const GATEWAY_FAILURE_CODES = {
  not_paired: 'not_paired',
  health_failed: 'health_failed',
  connect_failed: 'connect_failed',
  http_error: 'http_error',
  confirm_required: 'confirm_required',
  confirm_expired: 'confirm_expired',
  sync_skipped: 'sync_skipped',
  cancelled: 'cancelled',
  invoke_failed: 'invoke_failed',
} as const

const RETRYABLE_CODES = new Set<string>([
  GATEWAY_FAILURE_CODES.health_failed,
  GATEWAY_FAILURE_CODES.connect_failed,
  GATEWAY_FAILURE_CODES.http_error,
  GATEWAY_FAILURE_CODES.confirm_expired,
])

export function classifyGatewayCode(
  message: string,
  status = 0,
  confirmRequired = false,
): string {
  if (confirmRequired) return GATEWAY_FAILURE_CODES.confirm_required
  const raw = message || ''
  if (/未配对|not paired|notPaired/i.test(raw)) return GATEWAY_FAILURE_CODES.not_paired
  if (/确认令牌无效|confirm token|已过期/i.test(raw)) {
    return GATEWAY_FAILURE_CODES.confirm_expired
  }
  if (/无法连接|connectFailed|ECONNREFUSED|Failed to fetch/i.test(raw)) {
    return GATEWAY_FAILURE_CODES.connect_failed
  }
  if (/已取消|cancelled/i.test(raw)) return GATEWAY_FAILURE_CODES.cancelled
  if (status >= 500 || status === 429) return GATEWAY_FAILURE_CODES.http_error
  if (status >= 400) return GATEWAY_FAILURE_CODES.http_error
  return GATEWAY_FAILURE_CODES.invoke_failed
}

function isGatewayFailureShape(err: unknown): err is GatewayFailure {
  if (!err || typeof err !== 'object') return false
  const o = err as Record<string, unknown>
  return (
    typeof o.code === 'string' &&
    typeof o.message === 'string' &&
    typeof o.retryable === 'boolean'
  )
}

export function toGatewayFailure(
  err: unknown,
  extras?: { connectionId?: string; fiberState?: FiberState },
): GatewayFailure {
  if (err instanceof GatewayError) {
    const code =
      err.code ||
      classifyGatewayCode(err.message, err.status, err.confirmRequired)
    return {
      code,
      message: err.message,
      retryable: err.retryable ?? RETRYABLE_CODES.has(code),
      confirmRequired: err.confirmRequired,
      status: err.status,
      connectionId: extras?.connectionId,
      fiberState: extras?.fiberState,
    }
  }
  if (isGatewayFailureShape(err)) {
    return {
      ...err,
      connectionId: extras?.connectionId ?? err.connectionId,
      fiberState: extras?.fiberState ?? err.fiberState,
    }
  }
  const message = err instanceof Error ? err.message : String(err ?? '')
  const code = classifyGatewayCode(message)
  return {
    code,
    message,
    retryable: RETRYABLE_CODES.has(code),
    connectionId: extras?.connectionId,
    fiberState: extras?.fiberState,
  }
}

export function formatGatewayFailureForAgent(failure: GatewayFailure): string {
  return JSON.stringify({
    ok: false,
    code: failure.code,
    message: failure.message,
    retryable: failure.retryable,
    confirmRequired: Boolean(failure.confirmRequired),
    fiberState: failure.fiberState || null,
    connectionId: failure.connectionId || null,
  })
}

export function isStructuredGatewayFailureText(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed.startsWith('{')) return false
  try {
    const o = JSON.parse(trimmed) as { ok?: unknown; code?: unknown }
    return o.ok === false && typeof o.code === 'string'
  } catch {
    return false
  }
}
