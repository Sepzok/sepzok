/** Studio Agent 运行力度档：限额、思考开关、历史回喂窗口 */

import { formatTokenCount } from '../formatTokenCount.ts'
import { t } from '../i18n/runtime.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { notifyStudioDevPrefs } from '../studio/devPrefs.ts'

export { formatTokenCount } from '../formatTokenCount.ts'

export type AgentEffortTier = 'turbo' | 'standard' | 'siege' | 'uncapped'

/** UI 可选；auto 即标准（思考开）；turbo 强制无思考极速 */
export type AgentEffortPreference = 'auto' | 'turbo' | 'siege' | 'uncapped'

export type EffortTierLimits = {
  id: AgentEffortTier
  label: string
  /** 工具轮次上限；null = 不限 */
  maxTurns: number | null
  /** 本 run 累计 totalTokens 上限；null = 不限 */
  maxRunTokens: number | null
  /** 本 run check_preview 次数上限；null = 不限 */
  maxCheckPreview: number | null
  /** 单请求上下文字符硬预算 */
  contextCharBudget: number
  historyRecent: number
  enableThinking: boolean
}

const EFFORT_LABEL_KEYS: Record<AgentEffortTier, string> = {
  turbo: 'studio.effort.turbo',
  standard: 'studio.effort.standard',
  siege: 'studio.effort.siege',
  uncapped: 'studio.effort.uncapped',
}

type EffortTierStatic = Omit<EffortTierLimits, 'label'>

/** 极速与标准共用预算；唯一差异是 enableThinking */
const STANDARD_BUDGET = {
  maxTurns: null,
  maxRunTokens: 3_000_000,
  maxCheckPreview: null,
  contextCharBudget: 400_000,
  historyRecent: 32,
} as const

const EFFORT_TIER_STATIC: Record<AgentEffortTier, EffortTierStatic> = {
  turbo: {
    id: 'turbo',
    ...STANDARD_BUDGET,
    enableThinking: false,
  },
  standard: {
    id: 'standard',
    ...STANDARD_BUDGET,
    enableThinking: true,
  },
  siege: {
    id: 'siege',
    maxTurns: null,
    maxRunTokens: 8_000_000,
    maxCheckPreview: null,
    contextCharBudget: 500_000,
    historyRecent: 40,
    enableThinking: true,
  },
  uncapped: {
    id: 'uncapped',
    maxTurns: null,
    maxRunTokens: null,
    maxCheckPreview: null,
    contextCharBudget: 500_000,
    historyRecent: 40,
    enableThinking: true,
  },
}

function withLabel(staticLimits: EffortTierStatic): EffortTierLimits {
  return {
    ...staticLimits,
    get label() {
      return t(EFFORT_LABEL_KEYS[staticLimits.id])
    },
  }
}

/** Limits catalog; `label` resolves via i18n at read time. */
export const EFFORT_TIER_LIMITS: Record<AgentEffortTier, EffortTierLimits> = {
  turbo: withLabel(EFFORT_TIER_STATIC.turbo),
  standard: withLabel(EFFORT_TIER_STATIC.standard),
  siege: withLabel(EFFORT_TIER_STATIC.siege),
  uncapped: withLabel(EFFORT_TIER_STATIC.uncapped),
}

export const EFFORT_PREFERENCE_STORAGE_KEY = 'sepzok.studio.effortPreference'
export const THINKING_ENABLED_STORAGE_KEY = 'sepzok.studio.thinkingEnabled'

export function thinkingToEffortPreference(
  enabled: boolean,
): AgentEffortPreference {
  return enabled ? 'auto' : 'turbo'
}

export function parseThinkingEnabled(raw: string | null): boolean | null {
  if (raw === '1' || raw === 'true') return true
  if (raw === '0' || raw === 'false') return false
  return null
}

export function loadThinkingEnabled(): boolean {
  try {
    const stored = parseThinkingEnabled(
      hostStorageGet(THINKING_ENABLED_STORAGE_KEY),
    )
    if (stored != null) return stored
    const pref = parseEffortPreference(
      hostStorageGet(EFFORT_PREFERENCE_STORAGE_KEY),
    )
    const enabled = pref !== 'turbo'
    saveThinkingEnabled(enabled)
    return enabled
  } catch {
    return true
  }
}

export function saveThinkingEnabled(enabled: boolean): void {
  try {
    hostStorageSet(THINKING_ENABLED_STORAGE_KEY, enabled ? '1' : '0')
    saveEffortPreference(thinkingToEffortPreference(enabled))
  } catch {
    /* ignore quota */
  }
  notifyStudioDevPrefs()
}

/** 「自动」走标准，不再另开 LLM 预判。 */
export function resolveRunEffort(
  preference: AgentEffortPreference,
  _studioMode?: string,
): AgentEffortTier {
  if (preference === 'auto') return 'standard'
  return preference
}

export function getEffortLimits(tier: AgentEffortTier): EffortTierLimits {
  return EFFORT_TIER_LIMITS[tier]
}

export function softCharBudget(hardBudget: number): number {
  return Math.floor(hardBudget * 0.85)
}

export function softHysteresisFloor(hardBudget: number): number {
  return Math.floor(softCharBudget(hardBudget) * 0.75)
}

export function parseEffortPreference(raw: string | null): AgentEffortPreference {
  if (
    raw === 'siege' ||
    raw === 'uncapped' ||
    raw === 'turbo' ||
    raw === 'auto'
  ) {
    return raw
  }
  return 'auto'
}

export function loadEffortPreference(): AgentEffortPreference {
  try {
    return parseEffortPreference(
      hostStorageGet(EFFORT_PREFERENCE_STORAGE_KEY),
    )
  } catch {
    return 'auto'
  }
}

export function saveEffortPreference(pref: AgentEffortPreference): void {
  try {
    hostStorageSet(EFFORT_PREFERENCE_STORAGE_KEY, pref)
  } catch {
    /* ignore quota */
  }
}

export function effortCapHint(tier: AgentEffortTier): string {
  if (tier === 'turbo') {
    return t('studio.effort.cap.turbo')
  }
  const limits = getEffortLimits(tier)
  if (limits.maxRunTokens != null) {
    return t('studio.effort.cap.tokens', {
      label: limits.label,
      tokens: formatTokenCount(limits.maxRunTokens),
    })
  }
  if (limits.maxTurns != null) {
    return t('studio.effort.cap.turns', { maxTurns: limits.maxTurns })
  }
  return t('studio.effort.cap.generic')
}
