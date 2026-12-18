import { getLocale } from '../i18n/runtime.ts'
import type { Locale } from '../i18n/types.ts'
import {
  PLATFORM_EXAMPLE_DISPLAY_LABELS,
  type PlatformExampleDisplayEntry,
} from './platform-examples/displayLabels.ts'

export { PLATFORM_EXAMPLE_DISPLAY_LABELS }
export type { PlatformExampleDisplayEntry }

export function platformExampleDisplayLabel(id: string, locale: Locale = getLocale()): string {
  const key = id.trim().replace(/\.js$/i, '')
  if (!key) return ''
  const entry = PLATFORM_EXAMPLE_DISPLAY_LABELS[key]
  if (!entry) return ''
  return locale === 'en' ? entry.en : entry['zh-CN']
}
