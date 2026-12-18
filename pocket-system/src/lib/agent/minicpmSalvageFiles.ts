/** Extract fenced index.html / styles.css / main.js from MiniCPM 2B chat dumps. */

import { isMinicpm2bPackId } from './harnessPacks/types.ts'
import { isEmptyStarterApp } from '../studio/emptyStarter.ts'
import { applyFirstWriteReveal } from './tools/firstWriteReveal.ts'
import type { WorkspaceState } from './tools/types.ts'
import { markMutated, noteTurnBodies } from './tools/workspace.ts'

const ALLOWED = new Set(['index.html', 'styles.css', 'main.js'])

const FENCE_RE = /^```([a-zA-Z0-9_-]*)[^\n]*\n([\s\S]*?)```/gm
const CDATA_PATH_RE =
  /\bname="path"\s*>\s*(index\.html|styles\.css|main\.js)\s+name="content(?:s)?"\s*>\s*<!\[CDATA\[([\s\S]*?)\]\]>/gi
const LABEL_RE =
  /(?:^|\n)[ \t]*(?:当前[ \t]+)?(index\.html|styles\.css|main\.js)[ \t]*[:：][ \t]*/gi
const STYLES_REF = /href\s*=\s*["']?(?:\.\.\/|\.\/)?styles\.css\b/i
const MAIN_JS_REF = /src\s*=\s*["']?(?:\.\.\/|\.\/)?main\.js\b/i

export type MinicpmSalvagePath = 'index.html' | 'styles.css' | 'main.js'
export type MinicpmSalvageFiles = Partial<Record<MinicpmSalvagePath, string>>

function langToPath(lang: string): MinicpmSalvagePath | null {
  const key = lang.trim().toLowerCase()
  if (key === 'html') return 'index.html'
  if (key === 'css') return 'styles.css'
  if (key === 'javascript' || key === 'js') return 'main.js'
  return null
}

function lastIndexOfRe(src: string, re: RegExp): number {
  const copy = new RegExp(re.source, `${re.flags.replace('g', '')}g`)
  let last = -1
  let match: RegExpExecArray | null
  while ((match = copy.exec(src))) last = match.index
  return last
}

function labelToPath(nearby: string): MinicpmSalvagePath | null {
  const hits: { path: MinicpmSalvagePath; index: number }[] = []
  const html = lastIndexOfRe(nearby, /\bindex\.html\b/i)
  const css = lastIndexOfRe(nearby, /\bstyles\.css\b/i)
  const js = lastIndexOfRe(nearby, /\bmain\.js\b/i)
  if (html >= 0) hits.push({ path: 'index.html', index: html })
  if (css >= 0) hits.push({ path: 'styles.css', index: css })
  if (js >= 0) hits.push({ path: 'main.js', index: js })
  if (!hits.length) return null
  hits.sort((a, b) => b.index - a.index)
  return hits[0]!.path
}

function neededSiblings(html: string): MinicpmSalvagePath[] {
  const need: MinicpmSalvagePath[] = []
  if (STYLES_REF.test(html)) need.push('styles.css')
  if (MAIN_JS_REF.test(html)) need.push('main.js')
  return need
}

function putSalvage(
  out: MinicpmSalvageFiles,
  path: string,
  body: string,
): void {
  const text = body.replace(/\s+$/, '')
  if (!text.trim() || !ALLOWED.has(path) || out[path as MinicpmSalvagePath]) return
  out[path as MinicpmSalvagePath] = text
}

export function extractMinicpmSalvageFiles(text: string): MinicpmSalvageFiles {
  const out: MinicpmSalvageFiles = {}
  const src = text || ''

  const cdataRe = new RegExp(CDATA_PATH_RE.source, 'gi')
  let match: RegExpExecArray | null
  while ((match = cdataRe.exec(src))) {
    putSalvage(out, match[1] || '', match[2] || '')
  }

  FENCE_RE.lastIndex = 0
  while ((match = FENCE_RE.exec(src))) {
    const lang = match[1] || ''
    const body = (match[2] || '').replace(/\s+$/, '')
    if (!body.trim()) continue
    const nearby = src.slice(Math.max(0, match.index - 200), match.index)
    const path = langToPath(lang) || labelToPath(nearby)
    if (!path) continue
    putSalvage(out, path, body)
  }

  const labels: { path: MinicpmSalvagePath; start: number }[] = []
  const labelRe = new RegExp(LABEL_RE.source, 'gi')
  while ((match = labelRe.exec(src))) {
    const path = match[1]
    if (!path || !ALLOWED.has(path)) continue
    labels.push({
      path: path as MinicpmSalvagePath,
      start: match.index + match[0].length,
    })
  }
  for (let i = 0; i < labels.length; i++) {
    const row = labels[i]!
    if (out[row.path]) continue
    const end = labels[i + 1]?.start ?? src.length
    const raw = src.slice(row.start, end).trim()
    if (raw.startsWith('```')) continue
    putSalvage(out, row.path, raw)
  }
  return out
}

export function planMinicpmSalvageApply(
  extracted: MinicpmSalvageFiles,
  workspaceFiles: Record<string, string>,
): MinicpmSalvageFiles | null {
  const html = extracted['index.html']
  const css = extracted['styles.css']
  const js = extracted['main.js']

  if (html) {
    for (const path of neededSiblings(html)) {
      if (!extracted[path]) return null
    }
    const out: MinicpmSalvageFiles = { 'index.html': html }
    if (css) out['styles.css'] = css
    if (js) out['main.js'] = js
    return out
  }

  const existing = workspaceFiles['index.html'] || ''
  if (!existing || isEmptyStarterApp(workspaceFiles)) return null
  const out: MinicpmSalvageFiles = {}
  if (css) out['styles.css'] = css
  if (js) out['main.js'] = js
  return Object.keys(out).length ? out : null
}

export function shouldSalvageMinicpmChat(pack: {
  id: string
  loop: { salvageChatFiles?: boolean }
}): boolean {
  return isMinicpm2bPackId(pack.id) && pack.loop.salvageChatFiles === true
}

export function applyMinicpm2bChatSalvage(
  text: string,
  workspace: WorkspaceState,
): { paths: MinicpmSalvagePath[] } | null {
  const planned = planMinicpmSalvageApply(
    extractMinicpmSalvageFiles(text),
    workspace.files,
  )
  if (!planned || !Object.keys(planned).length) return null
  const paths = Object.keys(planned) as MinicpmSalvagePath[]
  for (const path of paths) {
    const body = planned[path]
    if (body == null) continue
    const before = workspace.files[path] ?? null
    workspace.files[path] = body
    workspace.readPaths.add(path)
    noteTurnBodies(workspace, path, before, body)
    applyFirstWriteReveal(workspace, path)
  }
  markMutated(workspace)
  workspace.lastPreviewCheckOk = false
  return { paths }
}
