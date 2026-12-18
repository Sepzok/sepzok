import type { ChatMessage, PocketApp } from '../../types'
import { hasUserChatTurns } from './createImMessages.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { formatAppSpecText } from './appSpec.ts'
import { parseAppSpecMarkdown } from './createPlanMarkdown.ts'
import { PLAN_SPEC_PATH } from './planFiles.ts'

/** Host-injected create-prefs tail; never part of the shared recipe. */
const CREATE_PREFS_TAIL_RE =
  /\n*(?:【制作偏好】|\[Making preferences\])[\s\S]*$/

export const CREATE_PROMPT_MAX_CHARS = 8000

export function stripCreatePrefsTail(text: string): string {
  return String(text || '')
    .replace(CREATE_PREFS_TAIL_RE, '')
    .replace(/\s+$/g, '')
    .trim()
}

export function normalizeCreatePrompt(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = stripCreatePrefsTail(value)
  if (!text) return undefined
  return text.length > CREATE_PROMPT_MAX_CHARS
    ? text.slice(0, CREATE_PROMPT_MAX_CHARS)
    : text
}

function isCatalogOrigin(app: Pick<PocketApp, 'origin' | 'presetId'>): boolean {
  if (app.presetId) return true
  const type = app.origin?.type
  return (
    type === 'official-copy' ||
    type === 'official-trial' ||
    type === 'legacy-preset'
  )
}

function firstUserChatText(messages: ChatMessage[] | undefined): string {
  if (!Array.isArray(messages)) return ''
  const row = messages.find(
    (m) =>
      m.role === 'user' &&
      (!m.kind || m.kind === 'chat') &&
      String(m.content || '').trim(),
  )
  return row?.content || ''
}

/** Stored spec, else stored field, else first user chat on a user-made app (not official copies). */
export function resolveCreatePrompt(
  app: Pick<
    PocketApp,
    'appSpec' | 'createPrompt' | 'messages' | 'origin' | 'presetId' | 'files'
  >,
): string | null {
  const fromFile = app.files?.[PLAN_SPEC_PATH]
  if (typeof fromFile === 'string' && fromFile.trim()) {
    const parsed = parseAppSpecMarkdown(fromFile)
    const specText = formatAppSpecText(parsed)
    if (specText) return specText
  }
  const spec = formatAppSpecText(app.appSpec)
  if (spec) return spec
  const stored = normalizeCreatePrompt(app.createPrompt)
  if (stored) return stored
  if (isCatalogOrigin(app)) return null
  return normalizeCreatePrompt(firstUserChatText(app.messages)) ?? null
}

export function shouldCaptureCreatePrompt(
  app: Pick<PocketApp, 'createPrompt' | 'messages' | 'files' | 'origin' | 'presetId'>,
): boolean {
  if (normalizeCreatePrompt(app.createPrompt)) return false
  if (isCatalogOrigin(app)) return false
  if (hasUserChatTurns(app.messages)) return false
  return isEmptyStarterApp(app.files)
}

export function stampCreatePrompt<T extends PocketApp>(
  app: T,
  userText: string,
): T {
  if (!shouldCaptureCreatePrompt(app)) return app
  const createPrompt = normalizeCreatePrompt(userText)
  if (!createPrompt) return app
  return { ...app, createPrompt }
}

/**
 * First IndexedDB commit: the user turn is already on `app`.
 * Mutates `app` when capturing so the caller's in-memory copy stays aligned.
 */
export function applyCreatePromptOnCommit<T extends PocketApp>(app: T): T {
  if (normalizeCreatePrompt(app.createPrompt)) return app
  if (isCatalogOrigin(app)) return app
  if (!isEmptyStarterApp(app.files)) return app
  const createPrompt = normalizeCreatePrompt(firstUserChatText(app.messages))
  if (!createPrompt) return app
  app.createPrompt = createPrompt
  return app
}
