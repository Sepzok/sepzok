import { EMPTY_STARTER_ATTR } from '../studio/emptyStarter.ts'
import { firstMarkdownTitle, renderMarkdownSlides } from './markdown.ts'
import {
  parsePageData,
  pageDataTitle,
  type PageData,
  type PosterPageData,
  type SlidesPageData,
} from './data.ts'
import {
  PAGE_DATA_PATH,
  PAGE_MD_PATH,
  PAGE_THEME_PATH,
  parsePageTheme,
  type PageTheme,
} from './theme.ts'
import { escapeHtml } from '../htmlEscape.ts'

function hostChrome(theme: PageTheme): string {
  const { tokens } = theme
  const font = tokens.font || 'system-ui, sans-serif'
  const rule = tokens.rule || tokens.ink
  const border = tokens.cardBorder || `${tokens.ink}33`
  return [
    `body{margin:0;background:${tokens.bg};color:${tokens.ink};font-family:${font};text-align:center}`,
    `.deck{height:100dvh;overflow:auto;scroll-snap-type:y mandatory}`,
    `.slide{min-height:100dvh;scroll-snap-align:start;display:grid;place-content:center;place-items:center;padding:28px}`,
    `h1{letter-spacing:.16em;margin:0 0 8px}`,
    `h1:after{content:"";display:block;width:36px;height:2px;margin:12px auto;background:${rule}}`,
    `h2{margin:0 0 8px}`,
    `.card{border:1px solid ${border};padding:36px 22px;max-width:min(320px,100%)}`,
    `ul{list-style:none;padding:0;margin:12px 0 0;text-align:left}`,
    `li{margin:0 0 10px;word-break:break-word}`,
    theme.css.trim(),
  ]
    .filter(Boolean)
    .join('')
}

function wrapPage(title: string, articles: string, theme: PageTheme): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escapeHtml(title)}</title><style>${hostChrome(theme)}</style></head><body><section class="deck">${articles}</section></body></html>`
}

function slideCard(inner: string, emptyStarter?: boolean): string {
  const marker = emptyStarter ? ` ${EMPTY_STARTER_ATTR}="1"` : ''
  return `<article class="slide"${marker}><div class="card">${inner}</div></article>`
}

function linesList(lines?: string[]): string {
  if (!lines?.length) return ''
  return `<ul>${lines.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
}

export function renderPageMarkdown(
  markdown: string,
  theme: PageTheme,
  opts?: { emptyStarter?: boolean },
): string {
  const slides = renderMarkdownSlides(markdown)
  const title = firstMarkdownTitle(markdown)
  const articles = (slides.length ? slides : [''])
    .map((inner) => slideCard(inner, opts?.emptyStarter))
    .join('')
  return wrapPage(title, articles, theme)
}

export function renderPageData(
  data: PageData,
  theme: PageTheme,
  opts?: { emptyStarter?: boolean },
): string {
  const kind = theme.format.kind
  if (kind === 'md') {
    throw new Error('md 不要用 page.data.json')
  }
  if (kind === 'slides') {
    const slides = (data as SlidesPageData).slides
    const articles = slides
      .map((slide) => {
        const inner = [
          `<h1>${escapeHtml(slide.title)}</h1>`,
          slide.body ? `<p>${escapeHtml(slide.body)}</p>` : '',
          linesList(slide.items),
        ].join('')
        return slideCard(inner, opts?.emptyStarter)
      })
      .join('')
    return wrapPage(pageDataTitle(kind, data), articles, theme)
  }
  const poster = data as PosterPageData
  const inner = [
    `<h1>${escapeHtml(poster.title)}</h1>`,
    poster.kicker ? `<p>${escapeHtml(poster.kicker)}</p>` : '',
    linesList(poster.lines),
  ].join('')
  return wrapPage(poster.title, slideCard(inner, opts?.emptyStarter), theme)
}

export function isPageMarkdownApp(files: Record<string, string> | null | undefined): boolean {
  return Boolean(files?.[PAGE_MD_PATH]?.trim())
}

export function isPageContentApp(files: Record<string, string> | null | undefined): boolean {
  return Boolean(files?.[PAGE_MD_PATH]?.trim() || files?.[PAGE_DATA_PATH]?.trim())
}

/**
 * Derive index.html from theme + data or markdown.
 * Missing or illegal theme/data throws. Apps without content files are left untouched.
 */
export function materializePageFiles(
  files: Record<string, string>,
  opts?: { emptyStarter?: boolean },
): Record<string, string> {
  const hasMd = Boolean(files[PAGE_MD_PATH]?.trim())
  const hasData = Boolean(files[PAGE_DATA_PATH]?.trim())
  if (!hasMd && !hasData) return files
  const rawTheme = files[PAGE_THEME_PATH]
  if (!rawTheme || !String(rawTheme).trim()) {
    throw new Error('缺少 page.theme.json')
  }
  const theme = parsePageTheme(rawTheme)
  if (theme.format.kind === 'md') {
    if (hasData) throw new Error('这种样子只写 index.md')
    if (!hasMd) throw new Error('这种样子要写 index.md')
    files['index.html'] = renderPageMarkdown(files[PAGE_MD_PATH], theme, opts)
    return files
  }
  if (hasMd) throw new Error('这种样子只写 page.data.json')
  if (!hasData) throw new Error('缺少 page.data.json')
  const data = parsePageData(theme.format.kind, files[PAGE_DATA_PATH])
  files['index.html'] = renderPageData(data, theme, opts)
  return files
}

export function filesForPageDisplay(
  files: Record<string, string>,
): Record<string, string> {
  if (!isPageContentApp(files)) return files
  const next = { ...files }
  try {
    return materializePageFiles(next)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    next['index.html'] =
      `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>页</title></head><body><p>${escapeHtml(message)}</p></body></html>`
    return next
  }
}
