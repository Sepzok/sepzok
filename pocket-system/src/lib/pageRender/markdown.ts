import { escapeHtml } from '../htmlEscape.ts'

function inlineMarkdown(text: string): string {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}

function renderSlide(block: string): string {
  const lines = String(block)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const parts: string[] = []
  const list: string[] = []
  const flushList = () => {
    if (!list.length) return
    parts.push(
      `<ul>${list.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</ul>`,
    )
    list.length = 0
  }
  for (const line of lines) {
    if (line.startsWith('# ')) {
      flushList()
      parts.push(`<h1>${inlineMarkdown(line.slice(2))}</h1>`)
      continue
    }
    if (line.startsWith('## ')) {
      flushList()
      parts.push(`<h2>${inlineMarkdown(line.slice(3))}</h2>`)
      continue
    }
    if (line.startsWith('- ')) {
      list.push(line.slice(2))
      continue
    }
    flushList()
    parts.push(`<p>${inlineMarkdown(line)}</p>`)
  }
  flushList()
  return parts.join('')
}

export function firstMarkdownTitle(markdown: string): string {
  const match = String(markdown || '').match(/^#\s+(.+)$/m)
  return (match?.[1] || '一页').trim()
}

export function renderMarkdownSlides(markdown: string): string[] {
  return String(markdown || '')
    .split(/^\s*---\s*$/m)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(renderSlide)
}
