import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import type { ApiSettings, TokenUsage } from '../../types'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  createByokProvider,
  createOfficialProvider,
  normalizeEffortBindings,
} from './aiProviders.ts'
import {
  DEFAULT_MODEL_RATES_CNY,
  addUsage,
  estimateUsageCostCny,
  formatSessionUsageLine,
  isDeepSeekPeakHour,
  mergeModelRatesCny,
  resolveModelRate,
  withUsageCost,
} from './cost.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

const baseSettings = (model: string, rates?: ApiSettings['modelRatesCny']): ApiSettings => {
  const byok = createByokProvider({
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    models: [model, 'deepseek-flash', 'deepseek-v4-pro'],
    rates: rates as Record<string, import('../../types').ModelRateCny> | undefined,
  })
  const providers = [byok]
  return {
    providers,
    effortBindings: normalizeEffortBindings(null, providers),
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: 'sk-test',
    model,
    aiTransport: 'byok',
    modelRatesCny: rates,
  }
}

function officialSettings(model: string): ApiSettings {
  const official = createOfficialProvider([model])
  return {
    providers: [official],
    effortBindings: normalizeEffortBindings(null, [official]),
    baseUrl: '',
    apiKey: '',
    model,
    aiTransport: 'pocket_proxy',
  }
}

describe('mergeModelRatesCny', () => {
  it('includes flash/pro defaults', () => {
    const rates = mergeModelRatesCny(null)
    assert.deepEqual(rates['deepseek-flash'], DEFAULT_MODEL_RATES_CNY['deepseek-flash'])
    assert.deepEqual(rates['deepseek-v4-pro'], DEFAULT_MODEL_RATES_CNY['deepseek-v4-pro'])
  })

  it('lets user override flash rates', () => {
    const rates = mergeModelRatesCny({
      'deepseek-flash': {
        inputCacheHitPer1M: 0.1,
        inputCacheMissPer1M: 2,
        outputPer1M: 4,
      },
    })
    assert.equal(rates['deepseek-flash'].inputCacheMissPer1M, 2)
    assert.equal(rates['deepseek-v4-pro'].outputPer1M, 13.5)
  })

  it('fills official peak onto custom off-peak DeepSeek rates', () => {
    const rates = mergeModelRatesCny({
      'deepseek-flash': {
        inputCacheHitPer1M: 0.2,
        inputCacheMissPer1M: 2,
        outputPer1M: 5,
      },
    })
    assert.equal(rates['deepseek-flash'].outputPer1M, 5)
    assert.deepEqual(
      rates['deepseek-flash'].peak,
      DEFAULT_MODEL_RATES_CNY['deepseek-flash'].peak,
    )
  })

  it('refreshes stale shipped DeepSeek rates', () => {
    const rates = mergeModelRatesCny({
      'deepseek-v4-flash': {
        inputCacheHitPer1M: 0.05,
        inputCacheMissPer1M: 1.5,
        outputPer1M: 4.5,
        peak: {
          inputCacheHitPer1M: 0.1,
          inputCacheMissPer1M: 3,
          outputPer1M: 9,
        },
      },
    })
    assert.equal(rates['deepseek-flash'].inputCacheMissPer1M, 1)
    assert.equal(rates['deepseek-flash'].peak?.outputPer1M, 8)
  })
})

const OFF_PEAK = new Date('2026-08-21T20:00:00+08:00') // Friday 20:00 Beijing
const PEAK = new Date('2026-08-21T10:00:00+08:00') // Friday 10:00 Beijing

describe('isDeepSeekPeakHour', () => {
  it('treats Beijing weekdays 9–12 and 14–18 as peak', () => {
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T09:00:00+08:00')), true)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T11:59:00+08:00')), true)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T14:00:00+08:00')), true)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T17:59:00+08:00')), true)
    assert.equal(isDeepSeekPeakHour(OFF_PEAK), false)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T12:00:00+08:00')), false)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T13:59:00+08:00')), false)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-21T18:00:00+08:00')), false)
    assert.equal(isDeepSeekPeakHour(new Date('2026-08-22T10:00:00+08:00')), false)
  })
})

describe('estimateUsageCostCny', () => {
  it('prices flash with cache hit/miss at off-peak', () => {
    const usage: TokenUsage = {
      promptTokens: 1_000_000,
      completionTokens: 1_000_000,
      totalTokens: 2_000_000,
      cacheHitTokens: 500_000,
      cacheMissTokens: 500_000,
    }
    const cost = estimateUsageCostCny(
      usage,
      DEFAULT_MODEL_RATES_CNY['deepseek-flash'],
      OFF_PEAK,
    )
    // 0.5*0.02 + 0.5*1 + 1*4 = 0.01 + 0.5 + 4 = 4.51
    assert.equal(cost, 4.51)
  })

  it('prices flash at peak hours', () => {
    const usage: TokenUsage = {
      promptTokens: 1_000_000,
      completionTokens: 1_000_000,
      totalTokens: 2_000_000,
      cacheHitTokens: 500_000,
      cacheMissTokens: 500_000,
    }
    const cost = estimateUsageCostCny(
      usage,
      DEFAULT_MODEL_RATES_CNY['deepseek-flash'],
      PEAK,
    )
    // 0.5*0.04 + 0.5*2 + 1*8 = 0.02 + 1 + 8 = 9.02
    assert.equal(cost, 9.02)
  })

  it('prices pro with cache hit/miss at off-peak', () => {
    const usage: TokenUsage = {
      promptTokens: 1_000_000,
      completionTokens: 1_000_000,
      totalTokens: 2_000_000,
      cacheHitTokens: 0,
      cacheMissTokens: 1_000_000,
    }
    const cost = estimateUsageCostCny(
      usage,
      DEFAULT_MODEL_RATES_CNY['deepseek-v4-pro'],
      OFF_PEAK,
    )
    // 0 + 1*4.5 + 1*13.5 = 18
    assert.equal(cost, 18)
  })

  it('treats missing cache as all miss', () => {
    const usage: TokenUsage = {
      promptTokens: 1_000_000,
      completionTokens: 0,
      totalTokens: 1_000_000,
    }
    const cost = estimateUsageCostCny(
      usage,
      DEFAULT_MODEL_RATES_CNY['deepseek-flash'],
      OFF_PEAK,
    )
    assert.equal(cost, 1)
  })
})

describe('withUsageCost / resolveModelRate', () => {
  it('preserves completionMs and promptUnknown', () => {
    const priced = withUsageCost(
      {
        promptTokens: 0,
        completionTokens: 10,
        totalTokens: 10,
        completionMs: 800,
        promptUnknown: true,
      },
      { ...baseSettings('deepseek-v4-flash'), trackCostCny: false },
    )
    assert.equal(priced.completionMs, 800)
    assert.equal(priced.promptUnknown, true)
  })

  it('attaches cost for known models', () => {
    const priced = withUsageCost(
      { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000 },
      baseSettings('deepseek-v4-flash'),
    )
    assert.equal(priced.cacheMissTokens, 1_000_000)
    assert.ok(priced.costCny !== undefined)
    assert.ok((priced.costCny ?? 0) > 0)
  })

  it('omits cost when trackCostCny is false', () => {
    const priced = withUsageCost(
      { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000 },
      { ...baseSettings('deepseek-v4-flash'), trackCostCny: false },
    )
    assert.equal(priced.cacheMissTokens, 1_000_000)
    assert.equal(priced.costCny, undefined)
  })

  it('omits cost for unknown models', () => {
    const priced = withUsageCost(
      { promptTokens: 100, completionTokens: 10, totalTokens: 110 },
      baseSettings('gpt-4o-mini'),
    )
    assert.equal(priced.costCny, undefined)
    assert.equal(resolveModelRate(baseSettings('gpt-4o-mini')), null)
  })

  it('maps legacy deepseek-chat to flash rates', () => {
    const rate = resolveModelRate(baseSettings('deepseek-chat'))
    assert.deepEqual(rate, DEFAULT_MODEL_RATES_CNY['deepseek-flash'])
  })

  it('official Flash/Pro attach officialPoints and skip yuan', () => {
    const flash = withUsageCost(
      { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      officialSettings('deepseek-flash'),
    )
    assert.equal(flash.officialPoints, 40)
    assert.equal(flash.byokPoints, undefined)
    assert.equal(flash.costCny, undefined)

    const pro = withUsageCost(
      { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      officialSettings('deepseek-v4-pro'),
    )
    assert.equal(pro.officialPoints, 160)
    assert.equal(pro.costCny, undefined)
  })

  it('BYOK Flash/Pro attach byokPoints and keep yuan', () => {
    const flash = withUsageCost(
      { promptTokens: 1_000_000, completionTokens: 0, totalTokens: 1_000_000 },
      baseSettings('deepseek-flash'),
    )
    assert.equal(flash.byokPoints, 1_000_000)
    assert.equal(flash.officialPoints, undefined)
    assert.ok((flash.costCny ?? 0) > 0)

    const pro = withUsageCost(
      { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      baseSettings('deepseek-v4-pro'),
    )
    assert.equal(pro.byokPoints, 160)
    assert.equal(pro.officialPoints, undefined)
  })
})

describe('addUsage', () => {
  it('drops completionMs unless both sides measured duration', () => {
    const sum = addUsage(
      {
        promptTokens: 10,
        completionTokens: 5,
        totalTokens: 15,
      },
      {
        promptTokens: 0,
        completionTokens: 20,
        totalTokens: 20,
        completionMs: 2000,
        promptUnknown: true,
      },
    )
    assert.equal(sum.completionMs, undefined)
    assert.equal(sum.completionTokens, 25)
  })

  it('keeps completionMs and skips unknown prompt', () => {
    const sum = addUsage(
      {
        promptTokens: 80,
        completionTokens: 10,
        totalTokens: 90,
        completionMs: 800,
      },
      {
        promptTokens: 0,
        completionTokens: 20,
        totalTokens: 20,
        completionMs: 2000,
        promptUnknown: true,
      },
    )
    assert.equal(sum.promptTokens, 80)
    assert.equal(sum.completionTokens, 30)
    assert.equal(sum.completionMs, 2800)
    assert.equal(sum.promptUnknown, undefined)
  })

  it('marks prompt unknown only when both sides are unknown', () => {
    const sum = addUsage(
      {
        promptTokens: 0,
        completionTokens: 4,
        totalTokens: 4,
        promptUnknown: true,
        completionMs: 400,
      },
      {
        promptTokens: 0,
        completionTokens: 6,
        totalTokens: 6,
        promptUnknown: true,
        completionMs: 600,
      },
    )
    assert.equal(sum.promptUnknown, true)
    assert.equal(sum.promptTokens, 0)
    assert.equal(sum.completionMs, 1000)
  })

  it('sums tokens cache and cost', () => {
    const a = withUsageCost(
      {
        promptTokens: 1000,
        completionTokens: 0,
        totalTokens: 1000,
        cacheHitTokens: 800,
        cacheMissTokens: 200,
      },
      baseSettings('deepseek-v4-flash'),
    )
    const b = withUsageCost(
      {
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cacheHitTokens: 0,
        cacheMissTokens: 1000,
      },
      baseSettings('deepseek-v4-flash'),
    )
    const sum = addUsage(a, b)
    assert.equal(sum.promptTokens, 2000)
    assert.equal(sum.completionTokens, 500)
    assert.equal(sum.cacheHitTokens, 800)
    assert.equal(sum.cacheMissTokens, 1200)
    assert.ok(sum.costCny !== undefined)
    assert.ok(Math.abs((sum.costCny ?? 0) - ((a.costCny ?? 0) + (b.costCny ?? 0))) < 1e-12)
  })

  it('keeps official and BYOK points on separate totals', () => {
    const official = withUsageCost(
      { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      officialSettings('deepseek-flash'),
    )
    const byok = withUsageCost(
      { promptTokens: 30, completionTokens: 10, totalTokens: 40 },
      baseSettings('deepseek-v4-pro'),
    )
    const sum = addUsage(official, byok)
    assert.equal(sum.officialPoints, 40)
    assert.equal(sum.byokPoints, 160)
  })
})

describe('formatSessionUsageLine', () => {
  it('includes yuan when cost present', () => {
    const line = formatSessionUsageLine({
      promptTokens: 10,
      completionTokens: 5,
      totalTokens: 15,
      costCny: 0.0123,
    })
    assert.match(line, /^会话累计：/)
    assert.match(line, /词元/)
    assert.match(line, /¥0\.0123/)
  })

  it('marks missing rate', () => {
    const line = formatSessionUsageLine({
      promptTokens: 1,
      completionTokens: 1,
      totalTokens: 2,
    })
    assert.match(line, /无单价/)
  })

  it('appends speed and omits unknown input', () => {
    const line = formatSessionUsageLine(
      {
        promptTokens: 0,
        completionTokens: 24,
        totalTokens: 24,
        completionMs: 2000,
        promptUnknown: true,
      },
      { trackCostCny: false },
    )
    assert.equal(line, '会话累计：输出 24 · 合计 24 词元 · 12 词元/秒')
  })

  it('labels official and BYOK points separately', () => {
    const line = formatSessionUsageLine({
      promptTokens: 10,
      completionTokens: 5,
      totalTokens: 15,
      officialPoints: 40_000,
      byokPoints: 160_000,
    })
    assert.match(line, /官方 40 点/)
    assert.match(line, /自备密钥 160 点/)
    assert.doesNotMatch(line, /无单价/)
  })

  it('hides cost segment when trackCostCny is false', () => {
    const line = formatSessionUsageLine(
      {
        promptTokens: 10,
        completionTokens: 5,
        totalTokens: 15,
        costCny: 0.0123,
      },
      { trackCostCny: false },
    )
    assert.equal(
      line,
      '会话累计：输入 10 · 输出 5 · 合计 15 词元',
    )
    assert.doesNotMatch(line, /¥|无单价/)
  })
})
