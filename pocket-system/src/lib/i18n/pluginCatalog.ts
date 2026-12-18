import { CATALOGS } from './catalog.ts'
import type { PluginMessageBundle } from './pluginMessages.ts'
import { LOCALES, type Locale } from './types.ts'

/**
 * Messages owned by installed plugins. The host catalog resolves first; a
 * plugin key never shadows a host key. A key that two plugins both carry must
 * have the same text in each, so installing either one alone stays complete.
 */
const overlay: Record<Locale, Record<string, string>> = { 'zh-CN': {}, en: {} }

function hostHas(locale: Locale, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(CATALOGS[locale], key)
}

/** Add one plugin's zh-CN and en messages. Repeating the same bundle changes nothing. */
export function registerPluginMessages(bundle: PluginMessageBundle | null | undefined): void {
  if (!bundle) return
  for (const locale of LOCALES) {
    const rows = bundle[locale]
    if (!rows) continue
    for (const [key, value] of Object.entries(rows)) {
      if (typeof value !== 'string') {
        throw new Error(`Plugin message ${locale} ${key} is not a string`)
      }
      if (hostHas(locale, key)) {
        throw new Error(`Plugin message ${locale} ${key} is already in the host catalog`)
      }
      const prev = overlay[locale][key]
      if (prev !== undefined && prev !== value) {
        throw new Error(`Plugin message ${locale} ${key} has two different texts`)
      }
      overlay[locale][key] = value
    }
  }
}

export function pluginMessage(locale: Locale, key: string): string | undefined {
  return overlay[locale][key]
}

/** Test helper: forget every registered plugin message. */
export function resetPluginMessagesForTests(): void {
  for (const locale of LOCALES) overlay[locale] = {}
}

/** Host catalog plus the messages plugins registered so far. */
export function messagesWithPlugins(locale: Locale): Record<string, string> {
  return { ...CATALOGS[locale], ...overlay[locale] }
}
