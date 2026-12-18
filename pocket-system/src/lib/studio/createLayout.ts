import type { AppFileMap, ChatMessage } from '../../types'
import { ideaTitleFromCard } from './createImTurns.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { t } from '../i18n/runtime.ts'
import type { MessageParams } from '../i18n/types.ts'

/** First-create files that are only chrome / empty states — no persist yet. */
const LOGIC_RE = /localStorage|IndexedDB|store\.js/

/** Canonical zh-CN host copy. Display via `resolveHostFeedbackQuestion`. */
export const CREATE_LAYOUT_ASK_QUESTION = '先看看这一版版面，还要改什么？'
export const CREATE_PREVIEW_ASK_QUESTION = '先看看预览，还要改什么？'

export type HostAskTr = (key: string, params?: MessageParams) => string

export type HostFeedbackAskLabels = {
  accept: string
  acceptLayout?: string
  continueEdit: string
  appName?: string
  tr?: HostAskTr
  names?: Array<string | undefined>
}

export function hostAskNameCandidates(app: {
  name?: string
  files?: AppFileMap | null
  messages?: Array<Pick<ChatMessage, 'role' | 'kind' | 'content'>>
}): string[] {
  const idea = [...(app.messages ?? [])]
    .reverse()
    .find((row) => row.role === 'assistant' && row.kind === 'idea')
  return [
    app.name,
    ideaTitleFromCard(idea?.content || ''),
    titleFromCreateHtml(app.files),
  ]
}

export function hostFeedbackAskLabels(
  tr: HostAskTr,
  appName: string,
  extra?: { names?: Array<string | undefined> },
): HostFeedbackAskLabels {
  return {
    accept: tr('studio.ask.accept'),
    continueEdit: tr('studio.ask.continueEdit'),
    appName,
    tr,
    names: extra?.names,
  }
}

const PLACEHOLDER_APP_NAMES = new Set([
  '未命名应用',
  'untitled app',
  'untitled',
  '新应用',
])

/** Default empty-app labels — never show these in a layout/preview ask. */
export function isPlaceholderCreateAppName(
  name: string | undefined,
  tr?: HostAskTr,
): boolean {
  const raw = name?.trim() || ''
  if (!raw) return true
  const folded = raw.toLowerCase()
  if (PLACEHOLDER_APP_NAMES.has(folded)) return true
  if (!tr) return false
  const keys = ['library.apps.defaultName', 'errors.db.unnamedApp']
  return keys.some((key) => tr(key).trim().toLowerCase() === folded)
}

export function titleFromCreateHtml(files?: AppFileMap | null): string {
  const html = files?.['index.html'] || ''
  const h1 = html.match(/<h1\b[^>]*>([^<]+)<\/h1>/i)
  if (h1?.[1]) return h1[1].replace(/\s+/g, ' ').trim()
  const title = html.match(/<title>([^<]+)<\/title>/i)
  return title?.[1]?.replace(/\s+/g, ' ').trim() || ''
}

export function resolveHostFeedbackAppName(input: {
  names?: Array<string | undefined>
  tr?: HostAskTr
}): string {
  const tr = input.tr ?? t
  for (const name of input.names ?? []) {
    const next = name?.trim() || ''
    if (next && !isPlaceholderCreateAppName(next, tr)) return next
  }
  return tr('studio.ask.appFallback')
}

/** Host-owned feedback copy. Use the agent's question; do not rewrite into a layout ask. */
export function resolveHostFeedbackQuestion(input: {
  purpose?: string | null
  layoutAsk?: boolean
  appName?: string
  agentQuestion?: string
  tr?: HostAskTr
  names?: Array<string | undefined>
}): string {
  const agentQuestion = (input.agentQuestion || '').trim()
  if (agentQuestion) return agentQuestion
  if (input.purpose && input.purpose !== 'feedback') return ''
  const tr = input.tr ?? t
  const name = resolveHostFeedbackAppName({
    names: [...(input.names ?? []), input.appName],
    tr,
  })
  return tr('studio.ask.previewQuestion', { name })
}

/** Host-synthesized layout ask / confirm only after a real layout exists. */
export function hasPreviewableCreateLayout(
  files: AppFileMap | null | undefined,
): boolean {
  if (!files || Object.keys(files).length === 0) return false
  return !isEmptyStarterApp(files)
}

export function contentHasPersistLogic(text: string): boolean {
  return LOGIC_RE.test(text)
}

export function isCreateLayoutOnly(files: AppFileMap | null | undefined): boolean {
  if (!files) return false
  if (files['store.js']) return false
  const blob = Object.values(files).join('\n')
  return !contentHasPersistLogic(blob)
}

export function applyHostFeedbackAsk<
  T extends { purpose?: string; question?: string },
>(
  ask: T,
  labels: HostFeedbackAskLabels,
): T & {
  acceptLabel: string
  continueEditLabel: string
  question: string
} {
  const question = resolveHostFeedbackQuestion({
    purpose: ask.purpose,
    agentQuestion: ask.question,
    appName: labels.appName,
    tr: labels.tr,
    names: [...(labels.names ?? []), labels.appName],
  })
  return {
    ...ask,
    question,
    acceptLabel: labels.accept,
    continueEditLabel: labels.continueEdit,
  }
}

/** Rewrite this turn's agent ask. Do not overwrite an earlier layout ask. */
export function upsertHostFeedbackAskMessage<
  M extends { kind?: string; content: string },
>(
  messages: M[],
  opts: {
    agentQuestion: string
    displayQuestion: string
    append: (question: string) => M
  },
): M[] {
  const agentQ = opts.agentQuestion.trim()
  const displayQ = opts.displayQuestion.trim()
  if (!displayQ) return messages
  const lastAskAt = [...messages]
    .reverse()
    .findIndex((row) => row.kind === 'ask')
  const lastAskIdx = lastAskAt >= 0 ? messages.length - 1 - lastAskAt : -1
  const lastAsk = lastAskIdx >= 0 ? messages[lastAskIdx] : undefined
  if (lastAsk?.content === displayQ) return messages
  if (lastAsk && agentQ && lastAsk.content === agentQ && agentQ !== displayQ) {
    return messages.map((row, idx) =>
      idx === lastAskIdx ? { ...row, content: displayQ } : row,
    )
  }
  if (
    messages.some(
      (row) => row.kind === 'ask' && row.content.trim() === displayQ,
    )
  ) {
    return messages
  }
  return [...messages, opts.append(displayQ)]
}

/** Typed composer never holds a brief card. Start-making uses confirmCreatePlan. */
export function shouldHoldCreateBrief(_opts: {
  emptyCreate: boolean
  skipBrief?: boolean
  briefDone: boolean
  continueIntent?: boolean
}): boolean {
  return false
}

/** Empty-create send gates. Idea prompts must not reuse start-making skipBrief. */
export function planEmptyCreateGates(opts: {
  asIdea?: boolean
  skipBrief?: boolean
  skipCustomWrap?: boolean
  emptyFirstCreate: boolean
}): {
  skipBrief: boolean
  skipCustomWrap: boolean
  attachGuide: boolean
  skipGuide: boolean
  stampLayout: boolean
  injectEmptyPrefs: boolean
} {
  if (opts.asIdea) {
    return {
      skipBrief: true,
      skipCustomWrap: true,
      attachGuide: false,
      skipGuide: true,
      stampLayout: false,
      injectEmptyPrefs: false,
    }
  }
  const startMaking = Boolean(opts.skipBrief)
  return {
    skipBrief: true,
    skipCustomWrap: true,
    attachGuide: startMaking && opts.emptyFirstCreate,
    skipGuide: false,
    stampLayout: false,
    injectEmptyPrefs: startMaking && opts.emptyFirstCreate,
  }
}

/** Empty-create send: hold for the brief card, or continue to the Agent. */
export function dispatchEmptyCreateSend(opts: {
  emptyCreate: boolean
  skipBrief?: boolean
  briefDone: boolean
  continueIntent?: boolean
  onBrief: () => void
  onAgent: () => void
}): 'brief' | 'agent' {
  if (shouldHoldCreateBrief(opts)) {
    opts.onBrief()
    return 'brief'
  }
  opts.onAgent()
  return 'agent'
}
