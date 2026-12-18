export type Locale = 'zh-CN' | 'en'

export const LOCALES: readonly Locale[] = ['zh-CN', 'en'] as const

export const DEFAULT_LOCALE: Locale = 'zh-CN'

export const FALLBACK_LOCALE: Locale = 'zh-CN'

export type MessageParams = Record<string, string | number>

export type MessageCatalog = Readonly<Record<string, string>>
