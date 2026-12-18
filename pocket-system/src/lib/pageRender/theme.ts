import type { Locale } from '../i18n/types.ts'

export const PAGE_THEME_PATH = 'page.theme.json'
export const PAGE_MD_PATH = 'index.md'
export const PAGE_DATA_PATH = 'page.data.json'

export type PageThemeTokens = {
  bg: string
  ink: string
  font?: string
  rule?: string
  cardBorder?: string
}

export type PageFormatKind = 'poster' | 'slides' | 'md'

export type PageFormatSlot = {
  id: string
  label?: string
}

export type PageFormat = {
  kind: PageFormatKind
  slots?: PageFormatSlot[]
}

export type PageTheme = {
  name: string
  css: string
  tokens: PageThemeTokens
  format: PageFormat
}

export const PAGE_FORMAT_KINDS = ['poster', 'slides', 'md'] as const

export const SLOTS_BY_KIND: Record<PageFormatKind, readonly string[]> = {
  poster: ['title', 'kicker', 'lines'],
  slides: ['title', 'body', 'items'],
  md: [],
}

export const SLOT_LABELS: Record<string, string> = {
  title: '标题',
  kicker: '一句',
  lines: '条目',
  body: '一句',
  items: '条目',
}

export const BUILTIN_PAGE_THEME: PageTheme = {
  name: '默认',
  css: '',
  tokens: {
    bg: '#f5efe4',
    ink: '#3d2b1f',
    font: 'system-ui, sans-serif',
    rule: '#3d2b1f',
    cardBorder: '#3d2b1f33',
  },
  format: {
    kind: 'poster',
    slots: [
      { id: 'title', label: '标题' },
      { id: 'kicker', label: '一句' },
      { id: 'lines', label: '条目' },
    ],
  },
}

const COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const FONT = /^[a-z0-9][a-z0-9,\s\-]*$/i
const SLOT_ID = /^[a-z][a-z0-9_]{0,31}$/

function requireColor(value: unknown, field: string): string {
  const text = String(value || '').trim()
  if (!COLOR.test(text)) {
    throw new Error(`${field} 必须是 # 颜色`)
  }
  return text
}

function requireFont(value: unknown): string {
  const text = String(value || '').trim()
  if (!text || text.length > 80 || !FONT.test(text)) {
    throw new Error('tokens.font 只能是安全字体名')
  }
  return text
}

function stripLabel(value: unknown): string {
  const text = String(value || '')
    .replace(/<[^>]*>/g, '')
    .trim()
  if (text.length > 20) throw new Error('slot.label 太长')
  if (/[<>\\]/.test(text)) throw new Error('slot.label 不能含符号')
  return text
}

/** Reject script, imports, escapes, and any url() so theme CSS cannot leave the page. */
export function assertSafePageThemeCss(css: string): void {
  const src = String(css || '')
  if (/[<>\\]/.test(src)) throw new Error('样式不能含 < > 或反斜杠')
  if (/<\/style/i.test(src)) throw new Error('样式不能含 </style>')
  if (/<script/i.test(src)) throw new Error('样式不能含 script')
  if (/@import/i.test(src)) throw new Error('样式不能 @import')
  if (/url\s*\(/i.test(src)) throw new Error('样式不能使用 url()')
  if (/javascript:/i.test(src)) throw new Error('样式不能使用 javascript:')
  if (/expression\s*\(/i.test(src)) throw new Error('样式不能使用 expression()')
  if (/behavior\s*:/i.test(src)) throw new Error('样式不能使用 behavior')
  if (/-moz-binding/i.test(src)) throw new Error('样式不能使用 -moz-binding')
}

export function parsePageFormat(
  raw: unknown,
  opts?: { require?: boolean },
): PageFormat {
  if (raw == null) {
    if (opts?.require) throw new Error('缺少 format')
    return { kind: 'md' }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('format 必须是对象')
  }
  const rec = raw as Record<string, unknown>
  const kind = String(rec.kind || '').trim()
  if (!PAGE_FORMAT_KINDS.includes(kind as PageFormatKind)) {
    throw new Error('format.kind 只能是 poster、slides 或 md')
  }
  const allowed = SLOTS_BY_KIND[kind as PageFormatKind]
  if (kind === 'md') {
    if (rec.slots != null && (!Array.isArray(rec.slots) || rec.slots.length > 0)) {
      throw new Error('md 不要带 slots')
    }
    return { kind: 'md' }
  }
  if (rec.slots == null) {
    return {
      kind: kind as PageFormatKind,
      slots: allowed.map((id) => ({ id, label: SLOT_LABELS[id] })),
    }
  }
  if (!Array.isArray(rec.slots) || rec.slots.length > allowed.length) {
    throw new Error('format.slots 超出这种样子的字段')
  }
  const seen = new Set<string>()
  const slots: PageFormatSlot[] = []
  for (const item of rec.slots) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('format.slots 项不合法')
    }
    const row = item as Record<string, unknown>
    const id = String(row.id || '').trim()
    if (!SLOT_ID.test(id) || !allowed.includes(id)) {
      throw new Error(`format.slots 只能是 ${allowed.join('、')}`)
    }
    if (seen.has(id)) throw new Error(`format.slots 重复 ${id}`)
    seen.add(id)
    const slot: PageFormatSlot = { id }
    if (row.label != null) {
      const label = stripLabel(row.label)
      if (label) slot.label = label
    }
    slots.push(slot)
  }
  if (!seen.has('title')) throw new Error('format.slots 必须含 title')
  return { kind: kind as PageFormatKind, slots }
}

export function parsePageTheme(
  raw: string,
  opts?: { requireFormat?: boolean },
): PageTheme {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('page.theme.json 不是合法 JSON')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('page.theme.json 必须是对象')
  }
  const rec = data as Record<string, unknown>
  const tokensIn = rec.tokens
  if (!tokensIn || typeof tokensIn !== 'object' || Array.isArray(tokensIn)) {
    throw new Error('page.theme.json 缺少 tokens')
  }
  const tokensRec = tokensIn as Record<string, unknown>
  const css = typeof rec.css === 'string' ? rec.css : ''
  assertSafePageThemeCss(css)
  const name = String(rec.name || '').trim() || '未命名'
  const tokens: PageThemeTokens = {
    bg: requireColor(tokensRec.bg, 'tokens.bg'),
    ink: requireColor(tokensRec.ink, 'tokens.ink'),
  }
  if (tokensRec.font != null) tokens.font = requireFont(tokensRec.font)
  if (tokensRec.rule != null) tokens.rule = requireColor(tokensRec.rule, 'tokens.rule')
  if (tokensRec.cardBorder != null) {
    tokens.cardBorder = requireColor(tokensRec.cardBorder, 'tokens.cardBorder')
  }
  return {
    name,
    css,
    tokens,
    format: parsePageFormat(rec.format, { require: opts?.requireFormat }),
  }
}

export function serializePageTheme(theme: PageTheme): string {
  return `${JSON.stringify(theme)}\n`
}

export function formatFillHint(
  format: PageFormat,
  locale: Locale = 'zh-CN',
): string {
  const en = locale === 'en'
  if (format.kind === 'md') {
    return en
      ? 'Write only index.md. A poster is one # plus a paragraph. Slides: one # per page, with a line of --- between pages.'
      : '只写 index.md。海报一个 # 加一段。幻灯每页一个 #，页之间单独一行 ---。'
  }
  if (format.kind === 'slides') {
    return en
      ? 'Write only page.data.json. {"slides":[{"title":"Shop name","body":"One line","items":["Item"]}]}, at most 8 pages.'
      : '只写 page.data.json。{"slides":[{"title":"店名","body":"一句","items":["条目"]}]}，最多 8 页。'
  }
  return en
    ? 'Write only page.data.json. {"title":"Shop name","kicker":"One line","lines":["Item"]}.'
    : '只写 page.data.json。{"title":"店名","kicker":"一句","lines":["条目"]}。'
}
