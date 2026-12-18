import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  EFFORT_TIER_LIMITS,
  effortCapHint,
  formatTokenCount,
  getEffortLimits,
  parseEffortPreference,
  parseThinkingEnabled,
  resolveRunEffort,
  softCharBudget,
  softHysteresisFloor,
  thinkingToEffortPreference,
} from './effortTier.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('effortTier', () => {
  it('binds thinking: turbo off, others on', () => {
    assert.equal(EFFORT_TIER_LIMITS.turbo.enableThinking, false)
    assert.equal(EFFORT_TIER_LIMITS.standard.enableThinking, true)
    assert.equal(EFFORT_TIER_LIMITS.siege.enableThinking, true)
    assert.equal(EFFORT_TIER_LIMITS.uncapped.enableThinking, true)
  })

  it('turbo matches standard budget; only thinking differs', () => {
    const turbo = getEffortLimits('turbo')
    const standard = getEffortLimits('standard')
    assert.equal(turbo.maxTurns, null)
    assert.equal(turbo.maxRunTokens, 3_000_000)
    assert.equal(turbo.contextCharBudget, 400_000)
    assert.equal(turbo.historyRecent, 32)
    assert.equal(turbo.maxTurns, standard.maxTurns)
    assert.equal(turbo.maxRunTokens, standard.maxRunTokens)
    assert.equal(turbo.maxCheckPreview, standard.maxCheckPreview)
    assert.equal(turbo.contextCharBudget, standard.contextCharBudget)
    assert.equal(turbo.historyRecent, standard.historyRecent)
    assert.equal(turbo.enableThinking, false)
    assert.equal(standard.enableThinking, true)
  })

  it('no default tier caps turns; no tier caps check_preview', () => {
    assert.equal(getEffortLimits('standard').maxTurns, null)
    assert.equal(getEffortLimits('turbo').maxTurns, null)
    assert.equal(getEffortLimits('siege').maxTurns, null)
    assert.equal(getEffortLimits('siege').maxRunTokens, 8_000_000)
    assert.equal(getEffortLimits('siege').maxCheckPreview, null)
    assert.equal(getEffortLimits('uncapped').maxTurns, null)
    assert.equal(getEffortLimits('uncapped').maxRunTokens, null)
    assert.equal(getEffortLimits('uncapped').maxCheckPreview, null)
    assert.equal(getEffortLimits('turbo').maxCheckPreview, null)
    assert.equal(getEffortLimits('standard').maxCheckPreview, null)
  })

  it('soft budgets use 0.85 and hysteresis floor against 400k hard', () => {
    assert.equal(softCharBudget(400_000), 340_000)
    assert.equal(softHysteresisFloor(400_000), Math.floor(340_000 * 0.75))
  })

  it('formats token counts', () => {
    assert.equal(formatTokenCount(500), '500')
    assert.equal(formatTokenCount(12_000), '12K')
    assert.equal(formatTokenCount(1_200_000), '1.2M')
    assert.equal(formatTokenCount(2_500_000_000), '2.5B')
  })

  it('parses preference safely', () => {
    assert.equal(parseEffortPreference('siege'), 'siege')
    assert.equal(parseEffortPreference('turbo'), 'turbo')
    assert.equal(parseEffortPreference('nope'), 'auto')
  })

  it('turbo cap hint points at thinking mode', () => {
    assert.match(effortCapHint('turbo'), /思考模式/)
  })

  it('maps thinking toggle onto auto/turbo and migrates old prefs', () => {
    assert.equal(thinkingToEffortPreference(true), 'auto')
    assert.equal(thinkingToEffortPreference(false), 'turbo')
    assert.equal(parseThinkingEnabled('1'), true)
    assert.equal(parseThinkingEnabled('0'), false)
    assert.equal(parseThinkingEnabled(null), null)
    assert.equal(parseEffortPreference('turbo') !== 'turbo', false)
    assert.equal(parseEffortPreference('auto') !== 'turbo', true)
    assert.equal(parseEffortPreference('siege') !== 'turbo', true)
    assert.equal(parseEffortPreference('uncapped') !== 'turbo', true)
  })

  it('resolveRunEffort: auto is standard; manual passes through', () => {
    assert.equal(resolveRunEffort('auto', 'app'), 'standard')
    assert.equal(resolveRunEffort('auto', 'skin'), 'standard')
    assert.equal(resolveRunEffort('auto'), 'standard')
    assert.equal(resolveRunEffort('turbo', 'app'), 'turbo')
    assert.equal(resolveRunEffort('siege', 'app'), 'siege')
    assert.equal(resolveRunEffort('uncapped', 'app'), 'uncapped')
  })
})
