import { t } from '../i18n/runtime.ts'
import { translateOffline } from './offline.ts'
import { translateOnline } from './online.ts'
import {
  detectTranslateLang,
  TRANSLATE_MAX_CHARS,
  type TranslateLang,
} from './prompt.ts'
import { resolveTranslateRoute } from './route.ts'

export type TranslateInput = {
  text?: unknown
  from?: unknown
  to?: unknown
}

export type TranslateResult = {
  text: string
}

function parseLang(raw: unknown, fallback: TranslateLang): TranslateLang {
  if (raw === 'zh' || raw === 'en') return raw
  if (raw === 'auto' || raw == null || raw === '') return fallback
  throw new Error(t('errors.translate.badLang'))
}

function isTranslateUserError(message: string): boolean {
  return (
    message === t('errors.translate.unavailable') ||
    message === t('errors.translate.tooLong') ||
    message === t('errors.translate.empty') ||
    message === t('errors.translate.badLang') ||
    message === t('errors.translate.failed')
  )
}

export function parseTranslateInput(input: TranslateInput): {
  text: string
  from: TranslateLang
  to: TranslateLang
} {
  const text = String(input.text ?? '').trim()
  if (!text) throw new Error(t('errors.translate.empty'))
  if (text.length > TRANSLATE_MAX_CHARS) throw new Error(t('errors.translate.tooLong'))
  const detected = detectTranslateLang(text)
  const from = parseLang(input.from, detected)
  const to = parseLang(input.to, from === 'zh' ? 'en' : 'zh')
  if (from === to) throw new Error(t('errors.translate.badLang'))
  return { text, from, to }
}

export type TranslateFacadeDeps = {
  route?: typeof resolveTranslateRoute
  offline?: typeof translateOffline
  online?: typeof translateOnline
}

export async function translateText(
  input: TranslateInput,
  deps: TranslateFacadeDeps = {},
): Promise<TranslateResult> {
  const parsed = parseTranslateInput(input)
  const route = (deps.route ?? resolveTranslateRoute)(parsed.text)
  if (route.kind === 'none') throw new Error(t('errors.translate.unavailable'))
  const run = route.kind === 'offline' ? (deps.offline ?? translateOffline) : (deps.online ?? translateOnline)
  try {
    return { text: await run(parsed) }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (isTranslateUserError(message)) throw err instanceof Error ? err : new Error(message)
    throw new Error(t('errors.translate.failed'))
  }
}
