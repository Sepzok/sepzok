import type { AppFileMap, ChatMessage } from '../../types'
import { isEmptyStarterApp } from './emptyStarter.ts'

const SKIP_KINDS = new Set(['thinking', 'status', 'usage'])
const MAX_MESSAGE_CHARS = 400
const MAX_TOTAL_CHARS = 4000
const FALLBACK_PUNCT = '<>{}();:=[]#/'

function collapseWs(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, max)
}

function messageText(msg: ChatMessage): string {
  if (msg.kind && SKIP_KINDS.has(msg.kind)) return ''
  return collapseWs(msg.content || '')
}

function fallbackFromFiles(files: AppFileMap | null | undefined): string {
  if (!files) return ''
  const chunks: string[] = []
  for (const key of ['index.html', 'main.js', 'styles.css'] as const) {
    const body = files[key]
    if (typeof body === 'string' && body.trim()) chunks.push(body)
  }
  return collapseWs(chunks.join(' '))
}

function conversationSource(opts: {
  draft: string
  messages: readonly ChatMessage[]
}): string {
  const parts: string[] = []
  const draft = collapseWs(opts.draft)
  if (draft) parts.push(draft)
  for (const msg of opts.messages) {
    const text = messageText(msg)
    if (text) parts.push(clip(text, MAX_MESSAGE_CHARS))
  }
  return collapseWs(parts.join(' '))
}

/** Visible chat/draft text — not thinking/status/usage, not file fallback. */
export function hasAgentCodeRainSource(opts: {
  draft: string
  messages: readonly ChatMessage[]
}): boolean {
  return Boolean(conversationSource(opts))
}

/** How many full column falls the preview overlay plays per modify. */
export const GHOST_RAIN_PASSES = 3
/** Hard cap so a tall preview cannot linger past the glance. */
export const GHOST_RAIN_MAX_MS = 10_000

export function ghostRainResetQuota(activeCols: number): number {
  return Math.max(1, activeCols) * GHOST_RAIN_PASSES
}

export function ghostRainShouldExhaust(opts: {
  resets: number
  quota: number
  elapsedMs: number
  maxMs?: number
}): boolean {
  if (opts.resets >= opts.quota) return true
  return opts.elapsedMs >= (opts.maxMs ?? GHOST_RAIN_MAX_MS)
}

/** Weaker overlay on a real preview: during a modify, or the first-page handoff burst. */
export function shouldShowGhostCodeRain(opts: {
  skinMode: boolean
  files: AppFileMap | null | undefined
  messages: readonly ChatMessage[]
  busy: boolean
  handoff?: boolean
}): boolean {
  if (opts.skinMode) return false
  if (!opts.busy && !opts.handoff) return false
  if (isEmptyStarterApp(opts.files)) return false
  return hasAgentCodeRainSource({
    draft: '',
    messages: opts.messages,
  })
}

/** Glyph stream for the create-time code rain. Conversation first; files if quiet. */
export function buildCodeRainSource(opts: {
  draft: string
  messages: readonly ChatMessage[]
  files?: AppFileMap | null
}): string {
  let source = conversationSource(opts)
  if (!source) source = fallbackFromFiles(opts.files)
  source = clip(source, MAX_TOTAL_CHARS)
  return source || FALLBACK_PUNCT
}
