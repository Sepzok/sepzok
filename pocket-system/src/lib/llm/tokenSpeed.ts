import type { TokenUsage } from '../../types'
import { t } from '../i18n/runtime.ts'

/** 短于此时长不展示速度，避免个位数毫秒算出夸张 tok/s */
export const MIN_COMPLETION_MS = 50
/** 实时速度滑动窗口 */
export const LIVE_WINDOW_MS = 2000
/** 端侧至少 2 个 decode 事件才认作可计量（整段一次回传不算） */
export const MIN_STREAM_TOKENS = 2

export function tokensPerSecond(usage?: TokenUsage | null): number | null {
  if (!usage) return null
  const ms = usage.completionMs
  const n = usage.completionTokens
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < MIN_COMPLETION_MS) {
    return null
  }
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null
  const tps = n / (ms / 1000)
  return Number.isFinite(tps) && tps > 0 ? tps : null
}

export function formatTokPerSec(tps: number): string {
  const text = tps >= 10 ? tps.toFixed(0) : tps.toFixed(1)
  return text.replace(/\.0$/, '')
}

export function formatTokenSpeed(tps: number | null): string | null {
  if (tps == null || !Number.isFinite(tps) || tps <= 0) return null
  return t('studio.usage.tokenSpeed', { speed: formatTokPerSec(tps) })
}

/** 窗口内 token 时间戳 → 实时 tok/s；样本不足则 null */
export function liveTokensPerSecond(
  timestamps: number[],
  now: number,
): number | null {
  const from = now - LIVE_WINDOW_MS
  const window: number[] = []
  for (const ts of timestamps) {
    if (ts >= from && ts <= now) window.push(ts)
  }
  if (window.length < MIN_STREAM_TOKENS) return null
  const span = window[window.length - 1]! - window[0]!
  if (span < MIN_COMPLETION_MS) return null
  const tps = window.length / (span / 1000)
  return Number.isFinite(tps) && tps > 0 ? tps : null
}

export function measureOnDeviceUsage(input: {
  tokenCount: number
  firstTokenAt: number
  lastTokenAt: number
}): { completionTokens: number; completionMs: number } | null {
  if (input.tokenCount < MIN_STREAM_TOKENS) return null
  const streamedMs =
    input.firstTokenAt > 0 && input.lastTokenAt > input.firstTokenAt
      ? input.lastTokenAt - input.firstTokenAt
      : 0
  if (streamedMs <= 0) return null
  return { completionTokens: input.tokenCount, completionMs: streamedMs }
}
