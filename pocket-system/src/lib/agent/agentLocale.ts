import { getLocale } from '../i18n/runtime.ts'
import type { Locale } from '../i18n/types.ts'

/** Locale of the whole Agent material set. Never mix zh/en in one run. */
export type AgentLocale = 'zh-CN' | 'en'

export function agentLocale(locale: Locale = getLocale()): AgentLocale {
  return locale === 'en' ? 'en' : 'zh-CN'
}

export function isEnglishAgentLocale(locale: AgentLocale | Locale = getLocale()): boolean {
  return agentLocale(locale as Locale) === 'en'
}
