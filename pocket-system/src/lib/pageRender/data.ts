import {
  PAGE_DATA_PATH,
  type PageFormatKind,
} from './theme.ts'

export { PAGE_DATA_PATH }

export type PosterPageData = {
  title: string
  kicker?: string
  lines?: string[]
}

export type SlidePageItem = {
  title: string
  body?: string
  items?: string[]
}

export type SlidesPageData = {
  slides: SlidePageItem[]
}

export type PageData = PosterPageData | SlidesPageData

function requireText(value: unknown, field: string): string {
  const text = String(value ?? '').trim()
  if (!text) throw new Error(`${field} 不能空`)
  if (text.length > 200) throw new Error(`${field} 太长`)
  return text
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value == null || String(value).trim() === '') return undefined
  return requireText(value, field)
}

function optionalLines(value: unknown, field: string): string[] | undefined {
  if (value == null) return undefined
  if (!Array.isArray(value) || value.length > 12) {
    throw new Error(`${field} 必须是不超过 12 条的数组`)
  }
  return value.map((item, i) => requireText(item, `${field}[${i}]`))
}

export function parsePageData(kind: PageFormatKind, raw: string): PageData {
  if (kind === 'md') {
    throw new Error('md 不要用 page.data.json')
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('page.data.json 不是合法 JSON')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('page.data.json 必须是对象')
  }
  const rec = data as Record<string, unknown>
  if (kind === 'poster') {
    return {
      title: requireText(rec.title, 'title'),
      kicker: optionalText(rec.kicker, 'kicker'),
      lines: optionalLines(rec.lines, 'lines'),
    }
  }
  if (!Array.isArray(rec.slides) || rec.slides.length < 1 || rec.slides.length > 8) {
    throw new Error('slides 必须是 1 到 8 页')
  }
  return {
    slides: rec.slides.map((item, i) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`slides[${i}] 不合法`)
      }
      const row = item as Record<string, unknown>
      return {
        title: requireText(row.title, `slides[${i}].title`),
        body: optionalText(row.body, `slides[${i}].body`),
        items: optionalLines(row.items, `slides[${i}].items`),
      }
    }),
  }
}

export function serializePageData(data: PageData): string {
  return `${JSON.stringify(data)}\n`
}

export function starterPageData(
  kind: Exclude<PageFormatKind, 'md'>,
  title: string,
  hint: string,
): PageData {
  if (kind === 'slides') {
    return { slides: [{ title, body: hint }] }
  }
  return { title, lines: [hint] }
}

export function pageDataTitle(kind: PageFormatKind, data: PageData): string {
  if (kind === 'slides') {
    const slides = (data as SlidesPageData).slides
    return slides[0]?.title || '一页'
  }
  return (data as PosterPageData).title || '一页'
}
