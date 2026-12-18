import type { Locale } from '../i18n/types.ts'

/** Stable prefix rule — do not interpolate locale here. */
export const USER_VISIBLE_LANG_RULE =
  '对人可见的文案（含中间助手消息、set_meta.name、库里的应用名、页面 title、应用界面）跟用户这轮消息的语言走；看不出时跟界面语言。调工具时不要用另一种语言旁白；没有要对人说的话就不要发助手消息。工具名、JSON、代码约定不变。'

export const USER_VISIBLE_LANG_RULE_EN =
  'Write all user-visible copy (streamed assistant text, set_meta.name, library app name, page title, in-app UI, ask_user, finish.summary) in English. Do not narrate tool calls in another language; if there is nothing to say to the user, omit assistant text. Tool names, JSON keys, and code conventions stay as specified.'

export const USER_VISIBLE_LANG_MARKER = '【用户可见语言】'
export const USER_VISIBLE_LANG_MARKER_EN = '[User-visible language]'

function hasUserVisibleLangMarker(text: string): boolean {
  return (
    text.includes(USER_VISIBLE_LANG_MARKER) ||
    text.includes(USER_VISIBLE_LANG_MARKER_EN)
  )
}

/** Per-turn hint on the current user message — not the system prefix. */
export function buildUserVisibleLangLine(locale: Locale): string {
  if (locale === 'en') {
    return `${USER_VISIBLE_LANG_MARKER_EN} UI locale is ${locale}. Write user-facing text (streamed assistant text, Q&A, ask_user, finish.summary, set_meta.name, in-app copy) in the language of this user turn; if unclear, follow the UI. Do not narrate tools. If there is nothing to say to the user, omit assistant text. Tool names, JSON, and code stay as specified.`
  }
  return `${USER_VISIBLE_LANG_MARKER}界面是 ${locale}。对人说的话（中间助手消息、问答、ask_user、finish.summary、set_meta.name、应用里的界面文案）跟用户这轮消息走；看不出时跟界面。调工具时不要旁白。工具名、JSON、代码仍按系统提示。`
}

/** Append the locale line once. Do not put locale in the fixed system prefix. */
export function appendUserVisibleLangLine(text: string, locale: Locale): string {
  if (hasUserVisibleLangMarker(text)) return text
  const line = buildUserVisibleLangLine(locale)
  const trimmed = text.trimEnd()
  return trimmed ? `${trimmed}\n\n${line}` : line
}

/** Drop the per-turn locale suffix so catalog prompt match stays exact. */
export function stripUserVisibleLangLine(text: string): string {
  const idxZh = text.indexOf(USER_VISIBLE_LANG_MARKER)
  const idxEn = text.indexOf(USER_VISIBLE_LANG_MARKER_EN)
  const idx =
    idxZh < 0 ? idxEn : idxEn < 0 ? idxZh : Math.min(idxZh, idxEn)
  if (idx < 0) return text.trimEnd()
  return text.slice(0, idx).trimEnd()
}
