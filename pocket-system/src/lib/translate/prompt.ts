import { stripOnDeviceThink } from '../llm/ondevice/chatPrompt.ts'

export const TRANSLATE_MAX_CHARS = 400
/** Enough for a 400-char zh↔en oneshot without silently truncating the tail. */
export const TRANSLATE_MAX_TOKENS = 512

export type TranslateLang = 'zh' | 'en'

export function detectTranslateLang(text: string): TranslateLang {
  const han = (text.match(/[\u4e00-\u9fff]/g) || []).length
  const latin = (text.match(/[A-Za-z]/g) || []).length
  return han >= 2 && han >= latin ? 'zh' : 'en'
}

export function buildTranslatePrompt(text: string, from: TranslateLang, to: TranslateLang): string {
  if (from === 'en' && to === 'zh') {
    return (
      'Translate the following English into Simplified Chinese. ' +
      'Output only the translation, no notes:\n\n' +
      text
    )
  }
  return (
    'Translate the following Chinese into natural English. ' +
    'Output only the translation, no notes:\n\n' +
    text
  )
}

export function stripTranslateArtifacts(raw: string): string {
  return stripOnDeviceThink(raw)
}
