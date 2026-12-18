/** Records one live DeepSeek create turn. Playback never reads this to call a model. */

import { preset as defaultByokPreset } from '../llm/presets.generated.ts'

export type PromoToolCallRecord = {
  name: string
  arguments: string
}

export type PromoTurnRecord = {
  elapsedMs: number
  model: string | null
  finishReason: string | null
  user: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  cacheHitTokens: number | null
  cacheHitReported: boolean
  cacheMissTokens: number | null
  cacheMissReported: boolean
  completionMs: number | null
  completionMsReported: boolean
  toolCalls: PromoToolCallRecord[]
  content: string | null
}

export type PromoReplayTotals = {
  turns: number
  elapsedMs: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
  cacheHitTokens: number | null
  cacheMissTokens: number | null
}

type CaptureSink = (row: PromoTurnRecord) => void

let sink: CaptureSink | null = null

export function setPromoReplayCapture(next: CaptureSink | null): void {
  sink = next
}

export function promoReplayCaptureArmed(): boolean {
  return sink != null
}

export function notePromoReplayTurn(row: PromoTurnRecord): void {
  sink?.(row)
}

export function sumPromoTurns(turns: readonly PromoTurnRecord[]): PromoReplayTotals {
  let cacheHit: number | null = 0
  let cacheMiss: number | null = 0
  let elapsed = 0
  let prompt = 0
  let completion = 0
  let total = 0
  for (const turn of turns) {
    elapsed += turn.elapsedMs
    prompt += turn.promptTokens
    completion += turn.completionTokens
    total += turn.totalTokens
    if (!turn.cacheHitReported) cacheHit = null
    else if (cacheHit != null) cacheHit += turn.cacheHitTokens ?? 0
    if (!turn.cacheMissReported) cacheMiss = null
    else if (cacheMiss != null) cacheMiss += turn.cacheMissTokens ?? 0
  }
  return {
    turns: turns.length,
    elapsedMs: elapsed,
    promptTokens: prompt,
    completionTokens: completion,
    totalTokens: total,
    cacheHitTokens: cacheHit,
    cacheMissTokens: cacheMiss,
  }
}

/** A record missing a required column cannot be used as a fixture. */
export function assertPromoReplayUsage(input: {
  turns: readonly PromoTurnRecord[]
  totals: PromoReplayTotals
  upstream: string
}): void {
  if (!input.turns.length) {
    throw new Error('做同款记录没有回合')
  }
  if (input.upstream !== defaultByokPreset.baseUrl) {
    throw new Error('做同款记录不是默认预设接口')
  }
  for (const turn of input.turns) {
    if (typeof turn.elapsedMs !== 'number' || turn.elapsedMs < 0) {
      throw new Error('做同款记录缺耗时')
    }
    if (typeof turn.promptTokens !== 'number') throw new Error('做同款记录缺 token')
    if (typeof turn.completionTokens !== 'number') throw new Error('做同款记录缺 token')
    if (typeof turn.totalTokens !== 'number') throw new Error('做同款记录缺 token')
    if (turn.cacheHitReported !== true && turn.cacheHitReported !== false) {
      throw new Error('做同款记录缺缓存命中')
    }
    if (turn.cacheHitReported) {
      if (typeof turn.cacheHitTokens !== 'number') {
        throw new Error('做同款记录缺缓存命中')
      }
    } else if (turn.cacheHitTokens != null) {
      throw new Error('做同款记录把未返回的缓存命中填成了数字')
    }
    if (turn.cacheMissReported !== true && turn.cacheMissReported !== false) {
      throw new Error('做同款记录缺缓存未命中')
    }
    if (!turn.cacheMissReported && turn.cacheMissTokens != null) {
      throw new Error('做同款记录把未返回的缓存未命中填成了数字')
    }
    if (turn.completionMsReported !== true && turn.completionMsReported !== false) {
      throw new Error('做同款记录缺 completion_ms 标记')
    }
    if (!turn.user.trim()) throw new Error('做同款记录缺用户句')
    if (!Array.isArray(turn.toolCalls)) throw new Error('做同款记录缺 tool_calls')
  }
  const totals = sumPromoTurns(input.turns)
  if (input.totals.turns !== totals.turns) throw new Error('做同款合计轮数不一致')
  if (input.totals.elapsedMs !== totals.elapsedMs) throw new Error('做同款合计耗时不一致')
  if (input.totals.promptTokens !== totals.promptTokens) {
    throw new Error('做同款合计 token 不一致')
  }
  if (input.totals.completionTokens !== totals.completionTokens) {
    throw new Error('做同款合计 token 不一致')
  }
  if (input.totals.totalTokens !== totals.totalTokens) {
    throw new Error('做同款合计 token 不一致')
  }
  if (input.totals.cacheHitTokens !== totals.cacheHitTokens) {
    throw new Error('做同款合计缓存命中不一致')
  }
  if (input.totals.cacheMissTokens !== totals.cacheMissTokens) {
    throw new Error('做同款合计缓存未命中不一致')
  }
}
