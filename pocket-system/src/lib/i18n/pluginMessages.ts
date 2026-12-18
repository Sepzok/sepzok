import type { Locale, MessageCatalog } from './types.ts'

export type PluginMessageBundle = {
  'zh-CN'?: Record<string, string> | null
  en?: Record<string, string> | null
}

function overlayLocale(
  base: MessageCatalog,
  extra: Record<string, string> | null | undefined,
): MessageCatalog | null {
  if (!extra) return null
  let next: Record<string, string> | null = null
  for (const key of Object.keys(extra)) {
    const value = extra[key]
    if (typeof value !== 'string') continue
    next ??= { ...base }
    next[key] = value
  }
  return next
}

/** Overlay plugin zh-CN / en records onto host messages. A missing bundle changes nothing. */
export function mergePluginMessages(
  base: Record<Locale, MessageCatalog>,
  bundles?: readonly (PluginMessageBundle | null | undefined)[] | null,
): Record<Locale, MessageCatalog> {
  if (!bundles?.length) return base
  let zh: MessageCatalog = base['zh-CN']
  let en: MessageCatalog = base.en
  let changed = false
  for (const bundle of bundles) {
    if (!bundle) continue
    const zhNext = overlayLocale(zh, bundle['zh-CN'])
    if (zhNext) {
      zh = zhNext
      changed = true
    }
    const enNext = overlayLocale(en, bundle.en)
    if (enNext) {
      en = enNext
      changed = true
    }
  }
  if (!changed) return base
  return { 'zh-CN': zh, en }
}
