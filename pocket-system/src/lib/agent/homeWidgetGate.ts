/** Narrow home-widget gate: widget.html (or declared entry) needs set_meta. */

import { parseHomeWidgetMeta } from '../homeWidget.ts'
import type { HomeWidget } from '../../types.ts'

const VIEWPORT_HEIGHT =
  /(?:min-|max-)?height\s*:\s*(?:100vh|100dvh)|min-height\s*:\s*var\(\s*--vvh/i

function productFiles(
  files: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [name, body] of Object.entries(files)) {
    if (name.startsWith('tests/')) continue
    out[name] = body
  }
  return out
}

export function hasHomeWidgetViewportCss(source: string): boolean {
  return VIEWPORT_HEIGHT.test(source)
}

export function homeWidgetGateMessage(input: {
  files: Record<string, string>
  homeWidget?: HomeWidget | null
}): string | null {
  const files = productFiles(input.files)
  const hasWidgetHtml = Object.prototype.hasOwnProperty.call(files, 'widget.html')
  const meta = parseHomeWidgetMeta(input.homeWidget)

  if (meta) {
    if (!Object.prototype.hasOwnProperty.call(files, meta.entry)) {
      return `homeWidget 入口文件不存在：${meta.entry}`
    }
    if (hasHomeWidgetViewportCss(files[meta.entry] || '')) {
      return [
        '首页卡片须贴合格子：用 height:100%，禁止 100vh / 100dvh / min-height:var(--vvh)。',
        '先 read_platform_example id=home-widget。',
      ].join('\n')
    }
    return null
  }

  if (!hasWidgetHtml) return null
  return [
    '有首页卡片文件却未声明。先 write_file widget.html，再 set_meta({ homeWidget: { entry: "widget.html", size: "s" } })。',
    '先 read_agent_workflow id=home-widget-skeleton。',
  ].join('\n')
}
