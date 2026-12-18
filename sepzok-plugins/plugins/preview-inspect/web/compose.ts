import type { AppFileMap } from '../../../src/types'
import type { Locale } from '../../../src/lib/i18n/types'

export type InspectInfo = {
  tag: string
  id: string
  classes: string
  text: string
  selector: string
  attrs: Record<string, string>
  openTag: string
  ancestors: string[]
  rect: { x: number; y: number; w: number; h: number }
  viewport: { w: number; h: number }
  style: {
    color: string
    background: string
    fontSize: string
    fontWeight: string
    display: string
    position: string
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function str(row: Record<string, unknown>, key: string, max = 300): string {
  const value = row[key]
  const s = typeof value === 'string' ? value : ''
  return s.length > max ? s.slice(0, max) : s
}

/** Validate a `picked` message payload coming out of the previewed document. */
export function parseInspectInfo(msg: { type?: unknown; info?: unknown }): InspectInfo | null {
  if (msg.type !== 'picked' || !isRecord(msg.info)) return null
  const info = msg.info
  if (typeof info.tag !== 'string' || !info.tag) return null
  if (!isRecord(info.rect) || !isRecord(info.viewport) || !isRecord(info.style)) return null
  const attrs: Record<string, string> = {}
  if (isRecord(info.attrs)) {
    for (const [k, v] of Object.entries(info.attrs)) {
      if (typeof v === 'string') attrs[k] = v
    }
  }
  const ancestors = Array.isArray(info.ancestors)
    ? info.ancestors.filter((v): v is string => typeof v === 'string').slice(0, 3)
    : []
  const num = (row: Record<string, unknown>, key: string) =>
    typeof row[key] === 'number' && Number.isFinite(row[key] as number)
      ? (row[key] as number)
      : 0
  return {
    tag: info.tag,
    id: str(info, 'id', 64),
    classes: str(info, 'classes', 160),
    text: str(info, 'text', 160),
    selector: str(info, 'selector', 300),
    attrs,
    openTag: str(info, 'openTag', 300),
    ancestors,
    rect: { x: num(info.rect, 'x'), y: num(info.rect, 'y'), w: num(info.rect, 'w'), h: num(info.rect, 'h') },
    viewport: { w: num(info.viewport, 'w'), h: num(info.viewport, 'h') },
    style: {
      color: str(info.style, 'color', 60),
      background: str(info.style, 'backgroundColor') || str(info.style, 'background', 60),
      fontSize: str(info.style, 'fontSize', 40),
      fontWeight: str(info.style, 'fontWeight', 40),
      display: str(info.style, 'display', 40),
      position: str(info.style, 'position', 40),
    },
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Guess where the picked element is authored: scan app files for the element id,
 * then its visible text, then its class names. Returns up to 3 `path:line`
 * candidates, best first. These are hints for the Agent, never a certainty.
 */
export function locateElementInFiles(files: AppFileMap, info: InspectInfo): string[] {
  const patterns: RegExp[] = []
  if (info.id) {
    const id = escapeRegExp(info.id)
    patterns.push(new RegExp(`id\\s*=\\s*["']${id}["']`))
    patterns.push(new RegExp(`(getElementById|querySelector|querySelectorAll)\\s*\\(\\s*["']#${id}["']`))
  }
  if (info.text && info.text.length >= 2) {
    patterns.push(new RegExp(escapeRegExp(info.text)))
  }
  for (const name of info.classes.split(/\s+/).filter((c) => c.length >= 3).slice(0, 2)) {
    patterns.push(new RegExp(`class\\s*=\\s*["'][^"']*\\b${escapeRegExp(name)}\\b[^"']*["']`))
  }
  if (patterns.length === 0) return []
  const hits: Array<{ score: number; at: string }> = []
  for (const [path, content] of Object.entries(files)) {
    if (typeof content !== 'string') continue
    const lines = content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      for (let p = 0; p < patterns.length; p++) {
        if (patterns[p].test(line)) {
          hits.push({ score: p, at: `${path}:${i + 1}` })
          break
        }
      }
    }
  }
  hits.sort((a, b) => a.score - b.score)
  const out: string[] = []
  for (const hit of hits) {
    if (!out.includes(hit.at)) out.push(hit.at)
    if (out.length >= 3) break
  }
  return out
}

const ZH = {
  target: (info: InspectInfo) => {
    const parts = [`${info.tag}`]
    if (info.id) parts.push(`#${info.id}`)
    if (info.classes) parts.push(`.${info.classes.split(/\s+/).filter(Boolean).slice(0, 2).join('.')}`)
    return parts.join('')
  },
}

export function composeInspectNote(input: {
  info: InspectInfo
  note: string
  candidates: readonly string[]
  locale: Locale
}): string {
  const { info, note, candidates, locale } = input
  const lines: string[] = []
  if (locale === 'zh-CN') {
    lines.push(`用户在预览中点选了一个元素，请按下面的修改要求处理：`)
    lines.push(`- 元素：${ZH.target(info)}`)
    if (info.text) lines.push(`- 可见文字：「${info.text}」`)
    lines.push(`- 选择器：${info.selector}`)
    lines.push(`- 位置：x=${info.rect.x}，y=${info.rect.y}，宽=${info.rect.w}，高=${info.rect.h}（预览宽度 ${info.viewport.w}）`)
    if (candidates.length > 0) {
      lines.push(`- 可能的源码位置（仅供参考）：${candidates.join('、')}`)
    }
    if (note.trim()) lines.push(`- 修改要求：${note.trim()}`)
  } else {
    lines.push(`The user picked an element in the preview. Please apply the change below:`)
    lines.push(`- Element: ${ZH.target(info)}`)
    if (info.text) lines.push(`- Visible text: "${info.text}"`)
    lines.push(`- Selector: ${info.selector}`)
    lines.push(`- Position: x=${info.rect.x}, y=${info.rect.y}, w=${info.rect.w}, h=${info.rect.h} (preview width ${info.viewport.w})`)
    if (candidates.length > 0) {
      lines.push(`- Likely source locations (hints only): ${candidates.join(', ')}`)
    }
    if (note.trim()) lines.push(`- Change request: ${note.trim()}`)
  }
  return lines.join('\n')
}
