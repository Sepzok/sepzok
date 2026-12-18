import type { Locale, MessageCatalog } from './types.ts'
import {
  chromeZh,
  settingsZh,
  helpZh,
  libraryZh,
  studioZh,
  promptsZh,
  errorsZh,
} from './locales/zh-CN/index.ts'
import { voiceChatZh } from './locales/zh-CN/voiceChat.ts'
import {
  chromeEn,
  settingsEn,
  helpEn,
  libraryEn,
  studioEn,
  promptsEn,
  errorsEn,
} from './locales/en/index.ts'
import { voiceChatEn } from './locales/en/voiceChat.ts'

function merge(...parts: Record<string, string>[]): MessageCatalog {
  const out: Record<string, string> = {}
  for (const part of parts) {
    for (const [k, v] of Object.entries(part)) {
      if (Object.prototype.hasOwnProperty.call(out, k)) {
        throw new Error(`Duplicate i18n key: ${k}`)
      }
      out[k] = v
    }
  }
  return out
}

export const CATALOGS: Record<Locale, MessageCatalog> = {
  'zh-CN': merge(
    chromeZh,
    voiceChatZh,
    settingsZh,
    helpZh,
    libraryZh,
    studioZh,
    promptsZh,
    errorsZh,
  ),
  en: merge(
    chromeEn,
    voiceChatEn,
    settingsEn,
    helpEn,
    libraryEn,
    studioEn,
    promptsEn,
    errorsEn,
  ),
}

export function catalogKeys(locale: Locale): string[] {
  return Object.keys(CATALOGS[locale]).sort()
}
