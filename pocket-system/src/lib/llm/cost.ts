import type {
  ApiSettings,
  ModelRateCny,
  ModelRateFieldsCny,
  TokenUsage,
} from '../../types'
import { formatPointCount } from '../formatPointCount.ts'
import { formatTokenCount } from '../formatTokenCount.ts'
import { t } from '../i18n/runtime.ts'
import { formatTokenSpeed, tokensPerSecond } from './tokenSpeed.ts'
import {
  DEEPSEEK_FLASH_MODEL,
  DEEPSEEK_PRO_MODEL,
  remapRetiredDeepSeekModelId,
} from './presets.generated.ts'
import {
  pointsForModelUsage,
  pointsLaneFromTransport,
} from './points.ts'

function modelKey(model: string): string {
  return remapRetiredDeepSeekModelId(model)
}

const FLASH_OFF_PEAK: ModelRateFieldsCny = {
  inputCacheHitPer1M: 0.02,
  inputCacheMissPer1M: 1,
  outputPer1M: 4,
}
const FLASH_PEAK: ModelRateFieldsCny = {
  inputCacheHitPer1M: 0.04,
  inputCacheMissPer1M: 2,
  outputPer1M: 8,
}

const FLASH_RATE: ModelRateCny = { ...FLASH_OFF_PEAK, peak: { ...FLASH_PEAK } }

const PRO_RATE: ModelRateCny = {
  inputCacheHitPer1M: 0.15,
  inputCacheMissPer1M: 4.5,
  outputPer1M: 13.5,
  peak: {
    inputCacheHitPer1M: 0.3,
    inputCacheMissPer1M: 9,
    outputPer1M: 27,
  },
}

/** Builtin rates follow the preset plugin's model ids. No preset means no rows. */
function builtinModelRates(): Record<string, ModelRateCny> {
  const out: Record<string, ModelRateCny> = {}
  if (DEEPSEEK_FLASH_MODEL) out[DEEPSEEK_FLASH_MODEL] = FLASH_RATE
  if (DEEPSEEK_PRO_MODEL) out[DEEPSEEK_PRO_MODEL] = PRO_RATE
  return out
}

export const DEFAULT_MODEL_RATES_CNY: Record<string, ModelRateCny> = builtinModelRates()

/** 旧内置单价。匹配则按新官方默认刷新。 */
const STALE_SHIPPED_RATES_CNY: ModelRateCny[] = [
  {
    inputCacheHitPer1M: 0.02,
    inputCacheMissPer1M: 1,
    outputPer1M: 2,
  },
  {
    inputCacheHitPer1M: 0.025,
    inputCacheMissPer1M: 3,
    outputPer1M: 6,
  },
  {
    inputCacheHitPer1M: 0.05,
    inputCacheMissPer1M: 1.5,
    outputPer1M: 4.5,
  },
  {
    inputCacheHitPer1M: 0.05,
    inputCacheMissPer1M: 1.5,
    outputPer1M: 4.5,
    peak: {
      inputCacheHitPer1M: 0.1,
      inputCacheMissPer1M: 3,
      outputPer1M: 9,
    },
  },
]

function rateFieldsEqual(
  a: ModelRateFieldsCny,
  b: ModelRateFieldsCny,
): boolean {
  return (
    a.inputCacheHitPer1M === b.inputCacheHitPer1M &&
    a.inputCacheMissPer1M === b.inputCacheMissPer1M &&
    a.outputPer1M === b.outputPer1M
  )
}

function shippedRateEqual(a: ModelRateCny, b: ModelRateCny): boolean {
  if (!rateFieldsEqual(a, b)) return false
  if (b.peak) {
    return Boolean(a.peak) && rateFieldsEqual(a.peak, b.peak)
  }
  return !a.peak
}

export function isStaleShippedDeepSeekRate(
  modelId: string,
  rate: ModelRateCny,
): boolean {
  const id = modelKey(modelId)
  if (id !== DEEPSEEK_FLASH_MODEL && id !== DEEPSEEK_PRO_MODEL) return false
  const pool =
    id === DEEPSEEK_PRO_MODEL
      ? STALE_SHIPPED_RATES_CNY.filter(
          (s) => s.inputCacheMissPer1M === 3 && s.outputPer1M === 6,
        )
      : STALE_SHIPPED_RATES_CNY.filter(
          (s) => !(s.inputCacheMissPer1M === 3 && s.outputPer1M === 6),
        )
  return pool.some((stale) => shippedRateEqual(rate, stale))
}

export const isStaleShippedPresetRate = isStaleShippedDeepSeekRate

function isValidRateFields(value: unknown): value is ModelRateFieldsCny {
  if (!value || typeof value !== 'object') return false
  const r = value as Record<string, unknown>
  return (
    isNonNegFinite(r.inputCacheHitPer1M) &&
    isNonNegFinite(r.inputCacheMissPer1M) &&
    isNonNegFinite(r.outputPer1M)
  )
}

export function isValidModelRateCny(value: unknown): value is ModelRateCny {
  if (!isValidRateFields(value)) return false
  const r = value as ModelRateCny
  if (r.peak === undefined) return true
  return isValidRateFields(r.peak)
}

/** 北京时间工作日高峰：9:00–12:00、14:00–18:00（半开区间）。 */
export function isDeepSeekPeakHour(at: Date = new Date()): boolean {
  if (!shanghaiIsWeekday(at)) return false
  const hour = shanghaiHour(at)
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18)
}

function shanghaiHour(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at)
  return Number(parts.find((p) => p.type === 'hour')?.value)
}

function shanghaiIsWeekday(at: Date): boolean {
  const weekday = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    weekday: 'short',
  }).format(at)
  return weekday !== 'Sat' && weekday !== 'Sun'
}

export function pickRateForTime(
  rate: ModelRateCny,
  at: Date = new Date(),
): ModelRateFieldsCny {
  if (rate.peak && isDeepSeekPeakHour(at)) return rate.peak
  return {
    inputCacheHitPer1M: rate.inputCacheHitPer1M,
    inputCacheMissPer1M: rate.inputCacheMissPer1M,
    outputPer1M: rate.outputPer1M,
  }
}

function cloneRate(rate: ModelRateCny): ModelRateCny {
  const out: ModelRateCny = {
    inputCacheHitPer1M: rate.inputCacheHitPer1M,
    inputCacheMissPer1M: rate.inputCacheMissPer1M,
    outputPer1M: rate.outputPer1M,
  }
  if (rate.peak && isValidRateFields(rate.peak)) {
    out.peak = {
      inputCacheHitPer1M: rate.peak.inputCacheHitPer1M,
      inputCacheMissPer1M: rate.peak.inputCacheMissPer1M,
      outputPer1M: rate.peak.outputPer1M,
    }
  }
  return out
}

function withDefaultPeak(id: string, rate: ModelRateCny): ModelRateCny {
  const out = cloneRate(rate)
  const def = DEFAULT_MODEL_RATES_CNY[id]
  if (!out.peak && def?.peak) {
    out.peak = {
      inputCacheHitPer1M: def.peak.inputCacheHitPer1M,
      inputCacheMissPer1M: def.peak.inputCacheMissPer1M,
      outputPer1M: def.peak.outputPer1M,
    }
  }
  return out
}

function isNonNegFinite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

/** 合并用户覆盖与内置默认；仅保留合法条目 */
export function mergeModelRatesCny(
  stored?: Record<string, ModelRateCny> | null,
): Record<string, ModelRateCny> {
  const out: Record<string, ModelRateCny> = {}
  for (const [id, rate] of Object.entries(DEFAULT_MODEL_RATES_CNY)) {
    out[id] = cloneRate(rate)
  }
  if (!stored || typeof stored !== 'object') return out
  for (const [id, rate] of Object.entries(stored)) {
    const key = modelKey(id)
    if (!key || !isValidModelRateCny(rate)) continue
    if (isStaleShippedDeepSeekRate(key, rate)) continue
    out[key] = withDefaultPeak(key, rate)
  }
  return out
}

export function resolveModelRate(
  settings: ApiSettings,
  model = settings.model,
): ModelRateCny | null {
  const id = modelKey(model)
  const rates = mergeModelRatesCny(settings.modelRatesCny)
  return rates[id] ?? null
}

/** 缺 cache 字段时按全部 prompt 未命中计费 */
export function cacheTokensForBilling(usage: TokenUsage): {
  cacheHitTokens: number
  cacheMissTokens: number
} {
  if (
    usage.cacheHitTokens !== undefined ||
    usage.cacheMissTokens !== undefined
  ) {
    return {
      cacheHitTokens: usage.cacheHitTokens ?? 0,
      cacheMissTokens:
        usage.cacheMissTokens !== undefined
          ? usage.cacheMissTokens
          : Math.max(0, usage.promptTokens - (usage.cacheHitTokens ?? 0)),
    }
  }
  return { cacheHitTokens: 0, cacheMissTokens: usage.promptTokens }
}

export function estimateUsageCostCny(
  usage: TokenUsage,
  rate: ModelRateCny,
  at: Date = new Date(),
): number {
  const { cacheHitTokens, cacheMissTokens } = cacheTokensForBilling(usage)
  const effective = pickRateForTime(rate, at)
  return (
    (cacheHitTokens / 1_000_000) * effective.inputCacheHitPer1M +
    (cacheMissTokens / 1_000_000) * effective.inputCacheMissPer1M +
    (usage.completionTokens / 1_000_000) * effective.outputPer1M
  )
}

/** 归一化 cache 字段并写入 costCny（关闭统计或无单价则省略费用） */
export function withUsageCost(
  usage: TokenUsage,
  settings: ApiSettings,
  model = settings.model,
  at: Date = new Date(),
): TokenUsage {
  const cache = cacheTokensForBilling(usage)
  const next: TokenUsage = {
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    totalTokens: usage.totalTokens,
    cacheHitTokens: cache.cacheHitTokens,
    cacheMissTokens: cache.cacheMissTokens,
    ...(usage.completionMs != null ? { completionMs: usage.completionMs } : {}),
    ...(usage.promptUnknown ? { promptUnknown: true } : {}),
  }
  // Global off still wins (legacy + UI master).
  attachLanePoints(next, settings, model)
  if (settings.trackCostCny === false) {
    return next
  }
  // Prefer per-model billingEnabled when providers exist
  if (settings.providers?.length) {
    let modelCfg = null as
      | { billingEnabled: boolean; billingMethod: string; ratesCny?: ModelRateCny }
      | null
    for (const p of settings.providers) {
      const m = p.models.find((x) => x.id === modelKey(model))
      if (m) {
        modelCfg = m
        break
      }
    }
    if (modelCfg) {
      if (!modelCfg.billingEnabled || modelCfg.billingMethod === 'cloud_quota') {
        return next
      }
      const rate = modelCfg.ratesCny ?? resolveModelRate(settings, model)
      if (rate) next.costCny = estimateUsageCostCny(next, rate, at)
      return next
    }
  }
  const rate = resolveModelRate(settings, model)
  if (rate) {
    next.costCny = estimateUsageCostCny(next, rate, at)
  }
  return next
}

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  const hasCost = a.costCny !== undefined || b.costCny !== undefined
  const hasCache =
    a.cacheHitTokens !== undefined ||
    a.cacheMissTokens !== undefined ||
    b.cacheHitTokens !== undefined ||
    b.cacheMissTokens !== undefined
  const aPrompt = a.promptUnknown ? 0 : a.promptTokens
  const bPrompt = b.promptUnknown ? 0 : b.promptTokens
  const out: TokenUsage = {
    promptTokens: aPrompt + bPrompt,
    completionTokens: a.completionTokens + b.completionTokens,
    totalTokens: a.totalTokens + b.totalTokens,
  }
  if (a.promptUnknown && b.promptUnknown) out.promptUnknown = true
  if (a.completionMs != null && b.completionMs != null) {
    out.completionMs = a.completionMs + b.completionMs
  }
  if (hasCache) {
    out.cacheHitTokens = (a.cacheHitTokens ?? 0) + (b.cacheHitTokens ?? 0)
    out.cacheMissTokens = (a.cacheMissTokens ?? 0) + (b.cacheMissTokens ?? 0)
  }
  if (hasCost) {
    out.costCny = (a.costCny ?? 0) + (b.costCny ?? 0)
  }
  if (a.officialPoints !== undefined || b.officialPoints !== undefined) {
    out.officialPoints = (a.officialPoints ?? 0) + (b.officialPoints ?? 0)
  }
  if (a.byokPoints !== undefined || b.byokPoints !== undefined) {
    out.byokPoints = (a.byokPoints ?? 0) + (b.byokPoints ?? 0)
  }
  return out
}

function attachLanePoints(
  usage: TokenUsage,
  settings: ApiSettings,
  model: string,
): void {
  const lane = pointsLaneFromTransport(settings.aiTransport)
  if (!lane) return
  const points = pointsForModelUsage(usage.totalTokens, model)
  if (points <= 0) return
  if (lane === 'official') usage.officialPoints = points
  else usage.byokPoints = points
}

export function formatCostCny(costCny: number): string {
  if (!Number.isFinite(costCny)) return t('studio.cost.unknown')
  if (costCny === 0) return t('studio.cost.zero')
  const amount =
    costCny < 0.0001 ? costCny.toFixed(6) : costCny.toFixed(4)
  return t('studio.cost.amount', { amount })
}

export type FormatSessionUsageOptions = {
  /** false：只显示 token，不接金额/无单价。默认 true（有 costCny 则显示，否则「无单价」） */
  trackCostCny?: boolean
}

/** Studio 会话累计一行（用量：K / M / B） */
export function formatSessionUsageLine(
  usage: TokenUsage,
  options?: FormatSessionUsageOptions,
): string {
  const body = usage.promptUnknown
    ? t('studio.usage.sessionBodyNoPrompt', {
        completion: formatTokenCount(usage.completionTokens),
        total: formatTokenCount(usage.totalTokens),
      })
    : t('studio.usage.sessionBody', {
        prompt: formatTokenCount(usage.promptTokens),
        completion: formatTokenCount(usage.completionTokens),
        total: formatTokenCount(usage.totalTokens),
      })
  const pointBits: string[] = []
  if ((usage.officialPoints ?? 0) > 0) {
    pointBits.push(
      t('studio.usage.officialPoints', {
        points: formatPointCount(usage.officialPoints ?? 0),
      }),
    )
  }
  if ((usage.byokPoints ?? 0) > 0) {
    pointBits.push(
      t('studio.usage.byokPoints', {
        points: formatPointCount(usage.byokPoints ?? 0),
      }),
    )
  }
  const bodyWithPoints = pointBits.length
    ? `${body} · ${pointBits.join(' · ')}`
    : body
  let line: string
  if (options?.trackCostCny === false) {
    line = t('studio.usage.session', { body: bodyWithPoints })
  } else if (usage.costCny !== undefined) {
    line = t('studio.usage.sessionWithCost', {
      body: bodyWithPoints,
      cost: formatCostCny(usage.costCny),
    })
  } else if (pointBits.length) {
    line = t('studio.usage.session', { body: bodyWithPoints })
  } else {
    line = t('studio.usage.sessionNoRate', { body })
  }
  const speed = formatTokenSpeed(tokensPerSecond(usage))
  return speed ? `${line} · ${speed}` : line
}
