import { isPlaceholderAppName } from '../../appDisplayName.ts'
import type { ChatMessage, PocketApp } from '../../../types.ts'
import type { WorkspaceState } from './types.ts'

const MAX_SHORT_NAME = 16
const MAX_PLAN_TITLE = 40
const REQUEST_PREFIX = /^(?:please|(?:can|could|would) you|i (?:want|need)|(?:make|build|create|design|write|develop|generate) (?:me|a|an|the|my))\b/i
/** Seeded launcher titles stay product-short; full request sentences are not names. */
const MAX_SEED_NAME = 8
const SEED_NAME_CLAUSE_RE = /[，,、；;]/

type DraftName = { name?: string; nameIsAutomatic?: boolean }

// Only the store can assign a collision suffix. Never infer ownership of an
// existing numbered name from its spelling alone.
function isDefaultLabel(name: string): boolean {
  return isPlaceholderAppName(name.replace(/ (?:[2-9]|[1-9]\d+)$/, ''))
}

export function needsCreationName(app: DraftName): boolean {
  const name = app.name?.trim() || ''
  return !name || (app.nameIsAutomatic !== false &&
    (isPlaceholderAppName(name) || (app.nameIsAutomatic === true && isDefaultLabel(name))))
}

function cleanAppName(raw: string): string {
  const line = raw.trim().split(/\n/)[0]?.replace(/\s+/g, ' ') ?? ''
  const cleaned = line.replace(/^#+\s*/, '').replace(/[*`]/g, '').trim()
  if (!cleaned || isDefaultLabel(cleaned)) return ''
  return cleaned
}

/** Only explicitly supplied titles get the plan document's longer English limit. */
export function isEnglishAppTitle(title: string): boolean {
  return /[a-z]/i.test(title) && !/[^\x20-\x7e’‘–—]/.test(title) &&
    !REQUEST_PREFIX.test(title) && !SEED_NAME_CLAUSE_RE.test(title)
}

export function clipDocumentTitle(title: string): string {
  if (title.length <= MAX_PLAN_TITLE) return title
  const boundary = isEnglishAppTitle(title) ? title.lastIndexOf(' ', MAX_PLAN_TITLE) : -1
  return title.slice(0, boundary > 0 ? boundary : MAX_PLAN_TITLE).trimEnd()
}

export function clipRequestName(raw: string): string {
  return [...cleanAppName(raw)].slice(0, MAX_SHORT_NAME).join('')
}

export function clipShortAppName(raw: string): string {
  const cleaned = cleanAppName(raw)
  return isEnglishAppTitle(cleaned) ? clipDocumentTitle(cleaned) : [...cleaned].slice(0, MAX_SHORT_NAME).join('')
}

/** True for 「番茄钟」「随手账」; false for 「记每天花销，能加一笔…」. */
export function looksLikeSeedAppName(raw: string): boolean {
  const name = clipRequestName(raw)
  if (!name) return false
  if (SEED_NAME_CLAUSE_RE.test(raw)) return false
  return [...name].length <= MAX_SEED_NAME
}

export function clipSeedAppName(raw: string): string {
  return looksLikeSeedAppName(raw) ? clipRequestName(raw) : ''
}

export function resolveFirstWriteAppName(input: {
  createPlanGoal?: string | null
  taskBrief?: string | null
  userVisibleHint?: string | null
}): string | null {
  for (const raw of [input.createPlanGoal, input.taskBrief, input.userVisibleHint]) {
    const name = clipSeedAppName(raw || '')
    if (name) return name
  }
  return null
}

/** Agent `set_meta.name` is a short title. Do not spill overflow into description. */
export function applyAgentSetMetaName(
  _current: { name?: string; description?: string },
  raw: string,
): { name?: string; description?: string } {
  const name = clipShortAppName(raw.trim())
  if (!name) return {}
  return { name }
}

/** Only use a document title from a completed entry, never a prompt or an arbitrary heading. */
export function entryAppName(html?: string): string {
  if (!html || html.includes('data-pocket-empty-starter')) return ''
  const head = html.slice(0, 8192).split(/<body\b|<\/head\s*>/i)[0]!
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
  const title = head.match(/<title(?:\s[^>]*)?>([^<]+)<\/title\s*>/i)?.[1]
  if (!title) return ''
  return clipShortAppName(title.replace(/\s+/g, ' ').replace(/&amp;/gi, '&'))
}

/** Native runs may return only metadata. Consult the merged entry after reading disk. */
export function completedAppName(
  app: DraftName & { name: string },
  planName: string | undefined,
  workspaceName: string | undefined,
  liveName: string | undefined,
  html?: string,
): string {
  if (app.nameIsAutomatic === false) return app.name
  // A legacy workspace may still carry the title of a plan from before a rename.
  if (app.nameIsAutomatic === undefined && !needsCreationName(app)) return app.name
  return clipShortAppName(planName || '') ||
    clipShortAppName(workspaceName || '') ||
    clipShortAppName(liveName || '') ||
    (needsCreationName(app) && entryAppName(html)) || app.name
}

export function applyFirstWriteReveal(
  workspace: WorkspaceState,
  path: string,
  userVisibleHint?: string | null,
): void {
  const entry = workspace.meta.entry || 'index.html'
  if (path !== entry && path !== 'index.html') return
  if (needsCreationName(workspace.meta)) {
    const planned = clipShortAppName(workspace.meta.createPlan?.name || '') ||
      entryAppName(workspace.files[path])
    if (planned) workspace.meta.name = planned
  }
  void userVisibleHint
}

export function hasWorkspaceEntryFile(
  files: Record<string, string> | null | undefined,
  entry?: string | null,
): boolean {
  if (!files) return false
  if (files['index.html']?.length) return true
  const path = (entry || '').trim()
  return Boolean(path && files[path]?.length)
}

export function resolveParkedRevealName(app: DraftName & {
  files?: Record<string, string>
  entry?: string
  createPlan?: { goal?: string; name?: string } | null
  taskBrief?: string | null
  messages?: Array<Pick<ChatMessage, 'role' | 'kind' | 'content'>>
}): string | null {
  if (!needsCreationName(app)) return app.name?.trim() || null
  const title = clipShortAppName(app.createPlan?.name || '') || entryAppName(app.files?.[app.entry || 'index.html'])
  if (title) return title
  const idea = [...(app.messages ?? [])]
    .reverse()
    .find((row) => row.role === 'assistant' && row.kind === 'idea')
  const user = [...(app.messages ?? [])]
    .reverse()
    .find((row) => row.role === 'user' && (row.kind || 'chat') === 'chat')
  const ideaTitle = (idea?.content || '').split('\n')[0] || ''
  return resolveFirstWriteAppName({
    createPlanGoal: app.createPlan?.goal,
    taskBrief: app.taskBrief,
    userVisibleHint: clipShortAppName(ideaTitle) || user?.content,
  })
}

export function withNamedForLauncher<T extends PocketApp>(app: T): T {
  const name = resolveParkedRevealName(app)
  if (!name || name === app.name) return app
  return { ...app, name }
}
